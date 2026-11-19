import Stripe from "stripe";
import { ApplicationError } from "../../domain/errors.js";
import {
  ACCESS_AMOUNT_MINOR,
  STRIPE_API_VERSION,
  type StripeBillingConfig,
  type BillingFinancialState,
} from "../../modules/billing/domain.js";

const id = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : (value?.id ?? null);
const iso = (value: number) => {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
  return new Date(value * 1000).toISOString();
};
const amount = (value: number | null) => {
  if (value === null || !Number.isSafeInteger(value) || value < 0)
    throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
  return BigInt(value);
};
export function hostedStripeUrl(
  value: string | null,
  kind: "checkout" | "portal" | "invoice"
) {
  const allowed =
    kind === "checkout"
      ? ["checkout.stripe.com"]
      : kind === "portal"
        ? ["billing.stripe.com"]
        : ["invoice.stripe.com", "pay.stripe.com"];
  try {
    const u = new URL(value ?? "");
    if (
      u.protocol !== "https:" ||
      !allowed.includes(u.hostname) ||
      u.username ||
      u.password ||
      u.port
    )
      throw new Error();
    return u.href;
  } catch {
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  }
}
/** Only this adapter handles the official Stripe SDK. No secret or raw error leaves it. */
export class StripeBillingGateway {
  private readonly sdk: Stripe;
  constructor(
    readonly config: StripeBillingConfig,
    fetcher?: typeof fetch
  ) {
    this.sdk = new Stripe(config.secretKey, {
      apiVersion: STRIPE_API_VERSION,
      maxNetworkRetries: 0,
      timeout: 15000,
      ...(fetcher ? { httpClient: Stripe.createFetchHttpClient(fetcher) } : {}),
    });
  }
  private async call<T>(fn: () => PromiseLike<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
    }
  }
  private mode(value: { livemode: boolean }) {
    if (value.livemode !== (this.config.mode === "live"))
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
  }
  verifySignature(raw: Buffer, signature: string) {
    try {
      if (
        !Buffer.isBuffer(raw) ||
        raw.length > 262144 ||
        signature.length > 4096
      )
        throw new Error();
      const event = this.sdk.webhooks.constructEvent(
        raw,
        signature,
        this.config.webhookSecret,
        300
      );
      this.mode(event);
      if (event.account) throw new Error(); // This product is not a Stripe Connect platform.
      return event;
    } catch {
      throw new ApplicationError("BILLING_WEBHOOK_INVALID");
    }
  }
  async price() {
    const p = await this.call(() =>
      this.sdk.prices.retrieve(this.config.priceId, { expand: ["product"] })
    );
    this.mode(p);
    const product = p.product;
    if (
      p.id !== this.config.priceId ||
      !p.active ||
      p.currency !== "brl" ||
      p.unit_amount !== ACCESS_AMOUNT_MINOR ||
      !/^7990(?:\.0+)?$/.test(String(p.unit_amount_decimal ?? "")) ||
      p.type !== "recurring" ||
      p.billing_scheme !== "per_unit" ||
      p.recurring?.interval !== this.config.interval ||
      p.recurring.interval_count !== 1 ||
      p.recurring.usage_type !== "licensed" ||
      typeof product === "string" ||
      product.deleted ||
      !product.active
    )
      throw new ApplicationError("BILLING_PRICE_UNAVAILABLE");
    return {
      amountMinor: ACCESS_AMOUNT_MINOR,
      currency: "BRL" as const,
      interval: this.config.interval,
    };
  }
  async customer(customerId: string, instance: string, workspace: string) {
    const c = await this.call(() => this.sdk.customers.retrieve(customerId));
    if (c.deleted)
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    this.mode(c);
    if (
      c.metadata.gaia_instance !== instance ||
      c.metadata.gaia_workspace !== workspace
    )
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    return c;
  }
  async createCustomer(instance: string, workspace: string, operation: string) {
    const c = await this.call(() =>
      this.sdk.customers.create(
        {
          metadata: {
            gaia_instance: instance,
            gaia_workspace: workspace,
            gaia_operation: operation,
          },
        },
        { idempotencyKey: operation }
      )
    );
    this.mode(c);
    return c.id;
  }
  async existingCustomers(instance: string, workspace: string) {
    const matches: { id: string; operation: string | null }[] = [];
    let after: string | undefined;
    // A restored snapshot may predate a sent operation. Scan authoritative listings,
    // not eventually-consistent Search or email, before creating another customer.
    for (let page = 0; page < 10; page++) {
      const list = await this.call(() =>
        this.sdk.customers.list({
          limit: 100,
          ...(after ? { starting_after: after } : {}),
        })
      );
      for (const c of list.data) {
        this.mode(c);
        if (
          c.metadata.gaia_instance === instance &&
          c.metadata.gaia_workspace === workspace
        )
          matches.push({
            id: c.id,
            operation: c.metadata.gaia_operation ?? null,
          });
      }
      if (!list.has_more) return matches;
      after = list.data.at(-1)?.id;
      if (!after) break;
    }
    throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
  }
  async customerIdentity(customerId: string, instance: string) {
    const c = await this.call(() => this.sdk.customers.retrieve(customerId));
    if (c.deleted)
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    this.mode(c);
    const workspace = c.metadata.gaia_workspace,
      operation = c.metadata.gaia_operation;
    if (
      c.metadata.gaia_instance !== instance ||
      !/^[a-f0-9-]{36}$/.test(workspace ?? "") ||
      !/^[a-f0-9-]{36}$/.test(operation ?? "")
    )
      return null;
    return { workspace: workspace!, operation: operation! };
  }
  async createCheckout(
    customer: string,
    instance: string,
    workspace: string,
    operation: string
  ) {
    // These inputs are persisted before sending. Replays must use exactly the same body and key.
    const metadata = {
      gaia_instance: instance,
      gaia_workspace: workspace,
      gaia_operation: operation,
    };
    return this.call(() =>
      this.sdk.checkout.sessions.create(
        {
          mode: "subscription",
          ui_mode: "hosted_page",
          currency: "brl",
          adaptive_pricing: { enabled: false },
          automatic_tax: { enabled: false },
          allow_promotion_codes: false,
          customer,
          client_reference_id: workspace,
          // Card only: never enable Pix/boleto or locally collected card data.
          // Postal address improves issuer/Radar risk signals and future fiscal
          // reconciliation; 3DS is risk-based, avoiding indiscriminate friction.
          allowed_payment_method_types: ["card"],
          billing_address_collection: "required",
          payment_method_options: {
            card: { request_three_d_secure: "automatic" },
          },
          line_items: [{ price: this.config.priceId, quantity: 1 }],
          metadata,
          subscription_data: { metadata },
          success_url: this.config.publicOrigin + "/?billing=success",
          cancel_url: this.config.publicOrigin + "/?billing=cancel",
        },
        { idempotencyKey: operation }
      )
    );
  }
  async checkout(
    sessionId: string,
    customer: string,
    instance: string,
    workspace: string,
    operation: string
  ) {
    const s = await this.call(() =>
      this.sdk.checkout.sessions.retrieve(sessionId)
    );
    this.mode(s);
    if (
      id(s.customer) !== customer ||
      s.mode !== "subscription" ||
      s.ui_mode !== "hosted_page" ||
      s.currency !== "brl" ||
      s.amount_total !== ACCESS_AMOUNT_MINOR ||
      s.payment_method_types.length !== 1 ||
      s.payment_method_types[0] !== "card" ||
      s.client_reference_id !== workspace ||
      s.metadata?.gaia_instance !== instance ||
      s.metadata.gaia_workspace !== workspace ||
      s.metadata.gaia_operation !== operation
    )
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    const items = await this.call(() =>
      this.sdk.checkout.sessions.listLineItems(sessionId, { limit: 2 })
    );
    if (
      items.has_more ||
      items.data.length !== 1 ||
      items.data[0]?.price?.id !== this.config.priceId ||
      items.data[0].quantity !== 1
    )
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    return {
      id: s.id,
      status: s.status,
      url: s.status === "open" ? hostedStripeUrl(s.url, "checkout") : null,
    };
  }
  async portal(customer: string, key: string) {
    // Portal is configured in Stripe: payment methods, invoices and cancellation only.
    const p = await this.call(() =>
      this.sdk.billingPortal.configurations.retrieve(
        this.config.portalConfigurationId
      )
    );
    this.mode(p);
    if (
      !p.active ||
      p.features.subscription_update.enabled ||
      !p.features.subscription_cancel.enabled ||
      !p.features.payment_method_update.enabled ||
      !p.features.invoice_history.enabled
    )
      throw new ApplicationError("BILLING_PRICE_UNAVAILABLE");
    const s = await this.call(() =>
      this.sdk.billingPortal.sessions.create(
        {
          customer,
          configuration: p.id,
          return_url: this.config.publicOrigin + "/?billing=portal",
        },
        { idempotencyKey: key }
      )
    );
    return hostedStripeUrl(s.url, "portal");
  }
  private async subscriptions(customer: string) {
    const result: Stripe.Subscription[] = [];
    let after: string | undefined;
    for (let page = 0; page < 10; page++) {
      const list = await this.call(() =>
        this.sdk.subscriptions.list({
          customer,
          status: "all",
          limit: 100,
          ...(after ? { starting_after: after } : {}),
        })
      );
      for (const s of list.data) {
        this.mode(s);
        if (id(s.customer) !== customer)
          throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
        result.push(s);
      }
      if (!list.has_more) return result;
      after = list.data.at(-1)?.id;
      if (!after) break;
    }
    throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
  }
  private async paidInvoice(
    invoiceId: string,
    customer: string,
    subscription: string,
    periodEnd: string
  ): Promise<"paid" | "pending" | "action_required" | "refunded" | "disputed"> {
    const invoice = await this.call(() =>
      this.sdk.invoices.retrieve(invoiceId)
    );
    this.mode(invoice);
    if (
      id(invoice.customer) !== customer ||
      invoice.parent?.type !== "subscription_details" ||
      id(invoice.parent.subscription_details?.subscription) !== subscription ||
      invoice.currency !== "brl"
    )
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    if (
      invoice.status !== "paid" ||
      amount(invoice.amount_paid) < BigInt(ACCESS_AMOUNT_MINOR) ||
      invoice.amount_remaining !== 0
    ) {
      const payments = await this.call(() =>
        this.sdk.invoicePayments.list({ invoice: invoiceId, limit: 100 })
      );
      if (payments.has_more)
        throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
      for (const payment of payments.data) {
        this.mode(payment);
        const piId =
          payment.payment.type === "payment_intent"
            ? id(payment.payment.payment_intent)
            : null;
        if (piId) {
          const pi = await this.call(() =>
            this.sdk.paymentIntents.retrieve(piId)
          );
          this.mode(pi);
          if (id(pi.customer) !== customer)
            throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
          if (pi.status === "requires_action") return "action_required";
        }
      }
      return "pending";
    }
    // A payment for an earlier/prorated period cannot grant a later full month.
    let linesAfter: string | undefined,
      periodCovered = false,
      linesComplete = false;
    for (let page = 0; page < 10; page++) {
      const lines = await this.call(() =>
        this.sdk.invoices.listLineItems(invoiceId, {
          limit: 100,
          ...(linesAfter ? { starting_after: linesAfter } : {}),
        })
      );
      for (const line of lines.data) {
        const details = line.parent?.subscription_item_details;
        if (
          line.parent?.type === "subscription_item_details" &&
          details?.subscription === subscription &&
          !details.proration &&
          line.pricing?.type === "price_details" &&
          line.pricing.price_details?.price === this.config.priceId &&
          line.currency === "brl" &&
          line.quantity === 1 &&
          line.amount === ACCESS_AMOUNT_MINOR &&
          iso(line.period.end) === periodEnd &&
          line.period.start * 1000 <= Date.now()
        )
          periodCovered = true;
      }
      if (!lines.has_more) {
        linesComplete = true;
        break;
      }
      linesAfter = lines.data.at(-1)?.id;
      if (!linesAfter) break;
    }
    if (!linesComplete)
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    if (!periodCovered) return "pending";
    const usedCharges = new Set<string>();
    let after: string | undefined,
      funds = 0n,
      refunded = false;
    for (let page = 0; page < 10; page++) {
      const list = await this.call(() =>
        this.sdk.invoicePayments.list({
          invoice: invoiceId,
          status: "paid",
          limit: 100,
          ...(after ? { starting_after: after } : {}),
        })
      );
      for (const payment of list.data) {
        this.mode(payment);
        if (
          id(payment.invoice) !== invoiceId ||
          payment.currency !== "brl" ||
          payment.status !== "paid"
        )
          throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
        let chargeId: string | null = null;
        if (payment.payment.type === "payment_intent") {
          const piId = id(payment.payment.payment_intent);
          if (!piId)
            throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
          const pi = await this.call(() =>
            this.sdk.paymentIntents.retrieve(piId)
          );
          this.mode(pi);
          if (
            id(pi.customer) !== customer ||
            pi.status !== "succeeded" ||
            pi.currency !== "brl"
          )
            return "pending";
          chargeId = id(pi.latest_charge);
        } else if (payment.payment.type === "charge")
          chargeId = id(payment.payment.charge);
        if (!chargeId)
          throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED"); // No offline mark-as-paid entitlement.
        if (usedCharges.has(chargeId))
          throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
        usedCharges.add(chargeId);
        const charge = await this.call(() =>
          this.sdk.charges.retrieve(chargeId)
        );
        this.mode(charge);
        if (
          id(charge.customer) !== customer ||
          charge.currency !== "brl" ||
          !charge.paid ||
          !charge.captured
        )
          return "pending";
        if (charge.disputed) {
          const disputes = await this.call(() =>
            this.sdk.disputes.list({ charge: charge.id, limit: 100 })
          );
          for (const dispute of disputes.data) {
            this.mode(dispute);
            if (id(dispute.charge) !== charge.id)
              throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
          }
          if (
            disputes.has_more ||
            disputes.data.length === 0 ||
            disputes.data.some(
              d => !["won", "warning_closed"].includes(d.status)
            )
          )
            return "disputed";
        }
        const net =
          amount(charge.amount_captured) - amount(charge.amount_refunded);
        if (net < 0n)
          throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
        refunded ||= charge.amount_refunded > 0;
        // Refund attribution is conservative when one charge covers multiple invoices.
        const allocated = amount(payment.amount_paid);
        const share =
          allocated -
          (amount(charge.amount_refunded) < allocated
            ? amount(charge.amount_refunded)
            : allocated);
        funds += net < share ? net : share;
      }
      if (!list.has_more)
        return funds >= BigInt(ACCESS_AMOUNT_MINOR)
          ? "paid"
          : refunded
            ? "refunded"
            : "pending";
      after = list.data.at(-1)?.id;
      if (!after) break;
    }
    throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
  }
  async reconcile(
    customer: string,
    instance: string,
    workspace: string,
    previous: BillingFinancialState | null
  ): Promise<BillingFinancialState> {
    await this.customer(customer, instance, workspace);
    const all = await this.subscriptions(customer),
      current = all.filter(
        s => !["canceled", "incomplete_expired"].includes(s.status)
      ),
      base: BillingFinancialState = {
        customerId: customer,
        subscriptionId: null,
        priceId: null,
        status: "none",
        periodEnd: null,
        paidThrough: null,
        cancelAtPeriodEnd: false,
        invoiceId: null,
        paymentState: "unverified",
        conflict: false,
      };
    if (current.length > 1)
      return { ...base, status: "conflict", conflict: true };
    const s = current[0] ?? all.sort((a, b) => b.created - a.created)[0];
    if (!s) return base;
    const item = s.items.data[0];
    if (
      s.metadata.gaia_instance !== instance ||
      s.metadata.gaia_workspace !== workspace ||
      s.items.has_more ||
      s.items.data.length !== 1 ||
      !item ||
      item.quantity !== 1 ||
      item.price.id !== this.config.priceId ||
      item.price.currency !== "brl" ||
      item.price.unit_amount !== ACCESS_AMOUNT_MINOR ||
      item.price.recurring?.interval !== this.config.interval ||
      item.price.recurring.interval_count !== 1
    )
      return {
        ...base,
        subscriptionId: s.id,
        status: "unrecognized_plan",
        conflict: true,
      };
    const result = {
      ...base,
      subscriptionId: s.id,
      priceId: item.price.id,
      status: s.pause_collection ? "paused" : s.status,
      periodEnd: iso(item.current_period_end),
      cancelAtPeriodEnd: s.cancel_at_period_end,
      invoiceId: id(s.latest_invoice),
    };
    if (
      !["active", "past_due", "unpaid", "incomplete"].includes(result.status) ||
      !result.invoiceId
    )
      return result;
    const payment = await this.paidInvoice(
      result.invoiceId,
      customer,
      s.id,
      result.periodEnd
    );
    if (result.status !== "active") return { ...result, paymentState: payment };
    if (payment === "paid")
      return {
        ...result,
        paymentState: payment,
        paidThrough: result.periodEnd,
      };
    // A pending update may leave a previously paid period running. Revalidate that payment, never trust its old snapshot.
    if (
      ["pending", "action_required"].includes(payment) &&
      previous?.subscriptionId === s.id &&
      previous.priceId === item.price.id &&
      previous.invoiceId &&
      previous.paidThrough &&
      Date.parse(previous.paidThrough) > Date.now() &&
      previous.invoiceId !== result.invoiceId &&
      (await this.paidInvoice(
        previous.invoiceId,
        customer,
        s.id,
        previous.paidThrough
      )) === "paid"
    )
      return {
        ...result,
        invoiceId: previous.invoiceId,
        paymentState: "paid",
        paidThrough: previous.paidThrough,
      };
    return { ...result, paymentState: payment };
  }
  async invoices(customer: string) {
    const list = await this.call(() =>
      this.sdk.invoices.list({ customer, limit: 20 })
    );
    return {
      items: list.data.map(invoice => {
        this.mode(invoice);
        if (
          id(invoice.customer) !== customer ||
          !Number.isSafeInteger(invoice.amount_due) ||
          !Number.isSafeInteger(invoice.amount_paid)
        )
          throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
        return {
          id: invoice.id,
          status: invoice.status ?? "draft",
          currency: invoice.currency.toUpperCase(),
          amountDueMinor: String(invoice.amount_due),
          amountPaidMinor: String(invoice.amount_paid),
          createdAt: iso(invoice.created),
          url: invoice.hosted_invoice_url
            ? hostedStripeUrl(invoice.hosted_invoice_url, "invoice")
            : null,
        };
      }),
      hasMore: list.has_more,
    };
  }
  async eventCustomer(type: string, objectId: string): Promise<string | null> {
    // Signed event references only route work. Access always comes from current canonical Stripe reads above.
    if (type.startsWith("customer.subscription."))
      return id(
        (await this.call(() => this.sdk.subscriptions.retrieve(objectId)))
          .customer
      );
    if (type.startsWith("customer.")) return objectId;
    if (type.startsWith("checkout.session."))
      return id(
        (await this.call(() => this.sdk.checkout.sessions.retrieve(objectId)))
          .customer
      );
    if (type.startsWith("invoice_payment.")) {
      const p = await this.call(() =>
        this.sdk.invoicePayments.retrieve(objectId)
      );
      return id(
        (await this.call(() => this.sdk.invoices.retrieve(id(p.invoice)!)))
          .customer
      );
    }
    if (type.startsWith("invoice."))
      return id(
        (await this.call(() => this.sdk.invoices.retrieve(objectId))).customer
      );
    let chargeId: string | null = objectId;
    if (type.startsWith("refund."))
      chargeId = id(
        (await this.call(() => this.sdk.refunds.retrieve(objectId))).charge
      );
    if (type.startsWith("charge.dispute."))
      chargeId = id(
        (await this.call(() => this.sdk.disputes.retrieve(objectId))).charge
      );
    if (chargeId)
      return id(
        (await this.call(() => this.sdk.charges.retrieve(chargeId))).customer
      );
    return null;
  }
}
