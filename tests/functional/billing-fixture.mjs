import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
export const billingConfig = {
  mode: "test",
  secretKey: "sk_test_fixture_no_external_access",
  webhookSecret: "whsec_fixture_webhook_signature_only",
  priceId: "price_gaia7990",
  interval: "month",
  portalConfigurationId: "bpc_gaiafixture",
  publicOrigin: "https://gaia-fixture.cloudfront.net",
  accessIncludesAdvertising: true,
  entitlementFreshSeconds: 300,
};
export function stripeFixture() {
  const now = Math.floor(Date.now() / 1000),
    calls = [],
    customers = new Map(),
    sessions = new Map(),
    byKey = new Map();
  const state = {
    subs: [],
    fail: null,
    timeoutCustomer: false,
    timeoutCheckout: false,
    checkoutStatus: "open",
    payment: "paid",
    refunded: 0,
    disputed: false,
    disputeStatus: "needs_response",
    price: {
      id: billingConfig.priceId,
      object: "price",
      livemode: false,
      active: true,
      currency: "brl",
      unit_amount: 7990,
      unit_amount_decimal: "7990",
      type: "recurring",
      billing_scheme: "per_unit",
      recurring: {
        interval: "month",
        interval_count: 1,
        usage_type: "licensed",
      },
      product: { id: "prod_gaia", object: "product", active: true },
    },
    portal: {
      id: billingConfig.portalConfigurationId,
      object: "billing_portal.configuration",
      livemode: false,
      active: true,
      features: {
        subscription_update: { enabled: false },
        subscription_cancel: { enabled: true },
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
      },
    },
    invoiceOverrides: {},
    lineOverrides: {},
    piOverrides: {},
    chargeOverrides: {},
    paymentOverrides: {},
    subscriptionsHasMore: false,
  };
  const invoice = (id, customer, sub) => ({
    id,
    object: "invoice",
    livemode: false,
    customer,
    parent: {
      type: "subscription_details",
      subscription_details: { subscription: sub.id },
    },
    currency: "brl",
    status: state.payment === "paid" ? "paid" : "open",
    amount_paid: state.payment === "paid" ? 7990 : 0,
    amount_due: 7990,
    amount_remaining: state.payment === "paid" ? 0 : 7990,
    created: now,
    hosted_invoice_url: "https://invoice.stripe.com/i/fixture",
    ...state.invoiceOverrides,
  });
  const list = (data, more = false) => ({
    object: "list",
    data,
    has_more: more,
    url: "/v1/fixture",
  });
  const response = data =>
    new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "request-id": "req_fixture",
      },
    });
  const fetcher = async (url, options = {}) => {
    const u = new URL(String(url)),
      method = options.method ?? "GET",
      body = new URLSearchParams(String(options.body ?? "")),
      headers = new Headers(options.headers),
      key = headers.get("Idempotency-Key");
    assert.equal(u.origin, "https://api.stripe.com");
    assert.equal(headers.get("Stripe-Version"), "2026-10-28.endive");
    calls.push({
      method,
      path: u.pathname,
      query: u.searchParams,
      body: new URLSearchParams(body),
      key,
    });
    if (state.fail === u.pathname || state.fail === "all")
      return new Response(
        JSON.stringify({
          error: {
            type: "api_error",
            message: "PRIVATE_PROVIDER_ERROR_MUST_NOT_LEAK",
          },
        }),
        { status: 503, headers: { "content-type": "application/json" } }
      );
    if (u.pathname === `/v1/prices/${billingConfig.priceId}`)
      return response(state.price);
    if (u.pathname === "/v1/customers" && method === "GET")
      return response(list([...customers.values()]));
    if (u.pathname === "/v1/customers" && method === "POST") {
      assert(key);
      let c = byKey.get(key);
      if (!c) {
        c = {
          id: "cus_" + randomUUID().replaceAll("-", ""),
          object: "customer",
          livemode: false,
          metadata: {
            gaia_instance: body.get("metadata[gaia_instance]"),
            gaia_workspace: body.get("metadata[gaia_workspace]"),
            gaia_operation: body.get("metadata[gaia_operation]"),
          },
        };
        customers.set(c.id, c);
        byKey.set(key, c);
      }
      if (state.timeoutCustomer) {
        state.timeoutCustomer = false;
        throw new Error("lost customer ACK");
      }
      return response(c);
    }
    if (u.pathname.startsWith("/v1/customers/"))
      return response(
        customers.get(u.pathname.split("/").at(-1)) ?? {
          id: u.pathname.split("/").at(-1),
          deleted: true,
        }
      );
    if (u.pathname === "/v1/subscriptions")
      return response(
        list(
          state.subs.filter(s => s.customer === u.searchParams.get("customer")),
          state.subscriptionsHasMore
        )
      );
    if (u.pathname.startsWith("/v1/subscriptions/"))
      return response(
        state.subs.find(s => s.id === u.pathname.split("/").at(-1))
      );
    if (u.pathname === "/v1/checkout/sessions" && method === "POST") {
      assert(key);
      let s = byKey.get(key);
      if (!s) {
        s = {
          id: "cs_test_" + randomUUID().replaceAll("-", ""),
          object: "checkout.session",
          livemode: false,
          customer: body.get("customer"),
          mode: body.get("mode"),
          ui_mode: body.get("ui_mode"),
          currency: body.get("currency"),
          amount_total: 7990,
          payment_method_types: ["card"],
          client_reference_id: body.get("client_reference_id"),
          metadata: {
            gaia_instance: body.get("metadata[gaia_instance]"),
            gaia_workspace: body.get("metadata[gaia_workspace]"),
            gaia_operation: body.get("metadata[gaia_operation]"),
          },
          url: "https://checkout.stripe.com/c/pay/fixture",
          status: "open",
        };
        sessions.set(s.id, s);
        byKey.set(key, s);
      }
      if (state.timeoutCheckout) {
        state.timeoutCheckout = false;
        throw new Error("lost checkout ACK");
      }
      return response(s);
    }
    if (/^\/v1\/checkout\/sessions\/[^/]+\/line_items$/.test(u.pathname))
      return response(
        list([
          {
            id: "li_fixture",
            quantity: 1,
            price: { id: billingConfig.priceId },
          },
        ])
      );
    if (u.pathname.startsWith("/v1/checkout/sessions/"))
      return response({
        ...sessions.get(u.pathname.split("/").at(-1)),
        status: state.checkoutStatus,
      });
    if (
      u.pathname ===
      `/v1/billing_portal/configurations/${billingConfig.portalConfigurationId}`
    )
      return response(state.portal);
    if (u.pathname === "/v1/billing_portal/sessions")
      return response({
        id: "bps_fixture",
        object: "billing_portal.session",
        url: "https://billing.stripe.com/p/session/fixture",
      });
    if (u.pathname === "/v1/invoices") {
      const customer = u.searchParams.get("customer"),
        sub = state.subs.find(s => s.customer === customer);
      return response(
        list(sub ? [invoice(sub.latest_invoice, customer, sub)] : [])
      );
    }
    if (u.pathname.startsWith("/v1/invoices/")) {
      const parts = u.pathname.split("/"),
        invoiceId = parts[3],
        sub =
          state.subs.find(s => s.latest_invoice === invoiceId) ?? state.subs[0];
      if (parts[4] === "lines")
        return response(
          list([
            {
              id: "il_fixture",
              currency: "brl",
              quantity: 1,
              amount: 7990,
              parent: {
                type: "subscription_item_details",
                subscription_item_details: {
                  subscription: sub.id,
                  subscription_item: "si_fixture",
                  proration: false,
                },
              },
              pricing: {
                type: "price_details",
                price_details: { price: billingConfig.priceId },
              },
              period: {
                start: now - 60,
                end: sub.items.data[0].current_period_end,
              },
              ...state.lineOverrides,
            },
          ])
        );
      return response(invoice(invoiceId, sub.customer, sub));
    }
    if (u.pathname === "/v1/invoice_payments")
      return response(
        list([
          {
            id: "inpay_fixture",
            object: "invoice_payment",
            livemode: false,
            invoice: u.searchParams.get("invoice"),
            currency: "brl",
            status: "paid",
            amount_paid: 7990,
            payment: { type: "payment_intent", payment_intent: "pi_fixture" },
            ...state.paymentOverrides,
          },
        ])
      );
    if (u.pathname === "/v1/invoice_payments/inpay_fixture")
      return response({
        id: "inpay_fixture",
        invoice: state.subs[0]?.latest_invoice,
      });
    if (u.pathname === "/v1/payment_intents/pi_fixture")
      return response({
        id: "pi_fixture",
        object: "payment_intent",
        livemode: false,
        customer: state.subs[0]?.customer,
        currency: "brl",
        status: "succeeded",
        latest_charge: "ch_fixture",
        ...state.piOverrides,
      });
    if (u.pathname === "/v1/charges/ch_fixture")
      return response({
        id: "ch_fixture",
        object: "charge",
        livemode: false,
        customer: state.subs[0]?.customer,
        currency: "brl",
        paid: true,
        captured: true,
        amount_captured: 7990,
        amount_refunded: state.refunded,
        disputed: state.disputed,
        ...state.chargeOverrides,
      });
    if (u.pathname === "/v1/disputes")
      return response(
        list([
          {
            id: "dp_fixture",
            charge: "ch_fixture",
            livemode: false,
            status: state.disputeStatus,
          },
        ])
      );
    if (u.pathname === "/v1/disputes/dp_fixture")
      return response({ id: "dp_fixture", charge: "ch_fixture" });
    if (u.pathname === "/v1/refunds/re_fixture")
      return response({ id: "re_fixture", charge: "ch_fixture" });
    assert.fail("Unexpected Stripe fixture route " + method + " " + u.pathname);
  };
  const active = (customer, status = "active") => {
    const c = customers.get(customer);
    assert(c);
    const s = {
      id: "sub_" + randomUUID().replaceAll("-", ""),
      object: "subscription",
      customer,
      livemode: false,
      metadata: { ...c.metadata },
      status,
      cancel_at_period_end: false,
      pause_collection: null,
      created: now,
      latest_invoice: "in_fixture",
      items: list([
        {
          id: "si_fixture",
          quantity: 1,
          price: structuredClone(state.price),
          current_period_end: now + 2592000,
        },
      ]),
    };
    state.subs = [s];
    return s;
  };
  const signed = (
    type,
    object,
    id = "evt_" + randomUUID().replaceAll("-", ""),
    created = now
  ) => {
    const raw = Buffer.from(
      JSON.stringify({
        id,
        object: "event",
        api_version: "2026-10-28.endive",
        livemode: false,
        type,
        created,
        data: { object },
      })
    );
    return {
      raw,
      signature: Stripe.webhooks.generateTestHeaderString({
        payload: raw.toString(),
        secret: billingConfig.webhookSecret,
      }),
      id,
    };
  };
  return { state, calls, customers, sessions, byKey, fetcher, active, signed };
}
