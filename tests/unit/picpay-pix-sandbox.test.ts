import test from "node:test";
import assert from "node:assert/strict";
import {
  PICPAY_SANDBOX_ORIGIN,
  PicPayPixSandbox,
  reconcilePicPayPix,
} from "../../server/src/adapters/providers/picpay-pix-sandbox.js";

const reference = "charge-sandbox-001";
const paidCharge = {
  merchantChargeId: reference,
  chargeStatus: "PAID",
  amount: 7990,
  originalAmount: 7990,
  refundedAmount: 0,
  transactions: [
    {
      paymentType: "PIX",
      transactionStatus: "PAID",
      transactionId: "tx-sandbox-001",
      amount: 7990,
      originalAmount: 7990,
      refundedAmount: 0,
      pix: { endToEndId: "E-PIX-SANDBOX-001" },
    },
  ],
};

test("PicPay settlement validation rejects mismatches and refunds", () => {
  assert.equal(reconcilePicPayPix(paidCharge, reference, 7990).status, "paid");
  const invalid = [
    { ...paidCharge, merchantChargeId: "another-reference" },
    { ...paidCharge, amount: 7989 },
    { ...paidCharge, originalAmount: 7989 },
    { ...paidCharge, refundedAmount: 1 },
    { ...paidCharge, chargeStatus: "REFUNDED" },
    { ...paidCharge, chargeStatus: "CHARGEBACK" },
    { ...paidCharge, transactions: [] },
    {
      ...paidCharge,
      transactions: [
        { ...paidCharge.transactions[0], paymentType: "CREDIT" },
      ],
    },
    {
      ...paidCharge,
      transactions: [
        { ...paidCharge.transactions[0], transactionStatus: "PENDING" },
      ],
    },
    {
      ...paidCharge,
      transactions: [
        { ...paidCharge.transactions[0], refundedAmount: 500 },
      ],
    },
    {
      ...paidCharge,
      transactions: [{ ...paidCharge.transactions[0], pix: {} }],
    },
    { data: { status: "PAID", merchantChargeId: reference } },
  ];
  for (const attempt of invalid)
    assert.notEqual(reconcilePicPayPix(attempt, reference, 7990).status, "paid");
  assert.equal(
    reconcilePicPayPix(
      { ...paidCharge, chargeStatus: "PRE_AUTHORIZED" },
      reference,
      7990
    ).status,
    "pending"
  );
  assert.throws(() => reconcilePicPayPix(paidCharge, "../escape", 7990));
  assert.throws(() => reconcilePicPayPix(paidCharge, reference, -1));
});

test("PicPay reuses sandbox OAuth and only reads charge status", async () => {
  const urls: string[] = [];
  const tokenValue = "sandbox.jwt.access_token_1234567890";
  const mock: typeof fetch = async (input, init) => {
    const url = String(input);
    urls.push(url);
    assert.equal(init?.redirect, "error");
    assert(url.startsWith(PICPAY_SANDBOX_ORIGIN + "/sandbox/"));
    if (url.endsWith("/oauth2/token")) {
      assert.equal(init?.method, "POST");
      const request = JSON.parse(String(init?.body)) as Record<string, string>;
      assert.equal(request.grant_type, "client_credentials");
      assert.equal(request.client_id, "sandbox-id");
      assert.equal(request.client_secret, "sandbox_secret");
      return new Response(
        JSON.stringify({
          access_token: tokenValue,
          token_type: "Bearer",
          expires_in: 300,
        }),
        { status: 200 }
      );
    }
    assert.equal(
      url,
      PICPAY_SANDBOX_ORIGIN + "/sandbox/v1/charge/" + reference
    );
    assert.equal(init?.method, "GET");
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer " + tokenValue
    );
    return new Response(JSON.stringify(paidCharge), { status: 200 });
  };
  const client = new PicPayPixSandbox(
    { clientId: "sandbox-id", clientSecret: "sandbox_secret" },
    mock
  );
  const result = await Promise.all([
    client.lookup(reference, 7990),
    client.lookup(reference, 7990),
  ]);
  assert.deepEqual(result, [
    { merchantChargeId: reference, status: "paid", amountMinor: 7990 },
    { merchantChargeId: reference, status: "paid", amountMinor: 7990 },
  ]);
  assert.equal(urls.filter(url => url.endsWith("/oauth2/token")).length, 1);
  assert.equal(urls.filter(url => url.includes("/charge/")).length, 2);
  assert(urls.every(url => !url.includes("picpay.com")));
});

test("PicPay rejects hostile charge references before network calls", async () => {
  let called = false;
  const mock: typeof fetch = async () => {
    called = true;
    throw new Error("never");
  };
  const client = new PicPayPixSandbox(
    { clientId: "sandbox-id", clientSecret: "sandbox_secret" },
    mock
  );
  await assert.rejects(client.lookup("https://example.invalid", 7990), {
    code: "INVALID_INPUT",
  });
  assert.equal(called, false);
  assert.throws(
    () => new PicPayPixSandbox({ clientId: "a", clientSecret: "b" })
  );
});

test("PicPay errors cannot become accepted settlements", async () => {
  const mock: typeof fetch = async () =>
    new Response("unauthorized", { status: 401 });
  const client = new PicPayPixSandbox(
    { clientId: "sandbox-id", clientSecret: "sandbox_secret" },
    mock
  );
  await assert.rejects(client.lookup(reference, 7990), {
    code: "BILLING_PROVIDER_UNAVAILABLE",
  });
});
