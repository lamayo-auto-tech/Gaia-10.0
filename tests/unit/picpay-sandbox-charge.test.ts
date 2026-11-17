import test from "node:test";
import assert from "node:assert/strict";
import {
  PicPayPixSandbox,
  PICPAY_SANDBOX_ORIGIN,
} from "../../server/src/adapters/providers/picpay-pix-sandbox.js";

const reference = "sandbox-gaia-001";
const buyer = {
  name: "Pessoa Teste",
  email: "sandbox@example.test",
  documentCpf: "12345678909",
  mobileAreaCode: "21",
  mobileNumber: "999999999",
};
const draft = {
  merchantChargeId: reference,
  amountMinor: 7990,
  buyer,
  buyerIp: "192.0.2.11",
};
const sample = {
  merchantChargeId: reference,
  chargeStatus: "PRE_AUTHORIZED",
  amount: 7990,
  originalAmount: 7990,
  refundedAmount: 0,
  transactions: [
    {
      paymentType: "PIX",
      amount: 7990,
      originalAmount: 7990,
      refundedAmount: 0,
      transactionStatus: "PRE_AUTHORIZED",
      pix: { qrCode: "000201PIX_SANDBOX_COPIA_E_COLA_FIXTURE" },
    },
  ],
};
const creds = {
  clientId: "sandbox-client-id",
  clientSecret: "sandbox_client_secret",
};

test("PicPay creates a QR code only on the sandbox charge endpoint", async () => {
  const requests: { url: string; method?: string }[] = [];
  const mock: typeof fetch = async (url, init) => {
    const target = String(url);
    requests.push({ url: target, method: init?.method });
    assert(target.startsWith(PICPAY_SANDBOX_ORIGIN + "/sandbox/"));
    assert.equal(init?.redirect, "error");
    if (target.endsWith("/oauth2/token"))
      return new Response(
        JSON.stringify({
          token_type: "Bearer",
          access_token: "sandbox_token_fixture_1234567890",
          expires_in: 300,
        }),
        { status: 200 }
      );
    assert.equal(target, PICPAY_SANDBOX_ORIGIN + "/sandbox/v1/charge/pix");
    assert.equal(init?.method, "POST");
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer sandbox_token_fixture_1234567890"
    );
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.paymentSource, "GATEWAY");
    assert.equal(payload.merchantChargeId, reference);
    assert.equal(payload.transactions[0].amount, 7990);
    assert.equal(payload.transactions[0].pix.expiration, 900);
    assert.equal(payload.customer.documentType, "CPF");
    assert.equal(payload.customer.document, buyer.documentCpf);
    assert.equal(payload.deviceInformation.ip, draft.buyerIp);
    assert.equal(payload.smartCheckoutId, undefined);
    return new Response(JSON.stringify(sample), { status: 200 });
  };
  const client = new PicPayPixSandbox(creds, mock);
  const result = await client.createSandboxPixCharge(draft);
  assert.deepEqual(result, {
    merchantChargeId: reference,
    amountMinor: 7990,
    qrCode: sample.transactions[0]!.pix.qrCode,
    status: "pending",
  });
  assert.equal(requests.length, 2);
  assert.equal(requests[1]?.method, "POST");
  assert.equal(JSON.stringify(result).includes("12345678909"), false);
  assert.equal(JSON.stringify(result).includes(creds.clientSecret), false);
});

test("PicPay rejects invalid buyer or amount before requesting a token", async () => {
  let requests = 0;
  const mock: typeof fetch = async () => {
    requests++;
    throw new Error("unexpected network");
  };
  const client = new PicPayPixSandbox(creds, mock);
  const bad = [
    { ...draft, amountMinor: 0 },
    { ...draft, amountMinor: 1.5 },
    { ...draft, buyer: { ...buyer, documentCpf: "123" } },
    { ...draft, buyerIp: "not-an-ip" },
    { ...draft, merchantChargeId: "../bad" },
  ];
  for (const item of bad)
    await assert.rejects(client.createSandboxPixCharge(item), {
      code: "INVALID_INPUT",
    });
  assert.equal(requests, 0);
});

test("PicPay provider ambiguity never triggers a second POST", async () => {
  let posts = 0;
  const mock: typeof fetch = async (url, init) => {
    if (String(url).endsWith("/oauth2/token"))
      return new Response(
        JSON.stringify({
          token_type: "Bearer",
          access_token: "sandbox_token_fixture_1234567890",
          expires_in: 300,
        }),
        { status: 200 }
      );
    posts++;
    assert.equal(init?.method, "POST");
    throw new Error("lost provider connection");
  };
  const client = new PicPayPixSandbox(creds, mock);
  await assert.rejects(client.createSandboxPixCharge(draft), {
    code: "BILLING_RECONCILIATION_REQUIRED",
  });
  assert.equal(posts, 1);
});

test("PicPay mismatched charge response never releases an entitlement", async () => {
  const mock: typeof fetch = async (url, init) =>
    String(url).endsWith("/oauth2/token")
      ? new Response(
          JSON.stringify({
            token_type: "Bearer",
            access_token: "sandbox_token_fixture_1234567890",
            expires_in: 300,
          }),
          { status: 200 }
        )
      : new Response(
          JSON.stringify({
            ...sample,
            merchantChargeId: "another-reference",
            chargeStatus: "PAID",
          }),
          { status: 200 }
        );
  const client = new PicPayPixSandbox(creds, mock);
  await assert.rejects(client.createSandboxPixCharge(draft), {
    code: "BILLING_RECONCILIATION_REQUIRED",
  });
});
