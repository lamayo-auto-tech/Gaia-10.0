import test from "node:test";
import assert from "node:assert/strict";
import { verifyPicPayNotification } from "../../server/src/adapters/providers/picpay-webhook.js";

const secret = "sandbox-webhook-token-test-only";
const reference = "charge-sandbox-123";
const notification = {
  type: "PAYMENT",
  data: { merchantChargeId: reference, status: "PAID" },
};

test("PicPay webhook only returns charge reference for trusted token", () => {
  assert.deepEqual(
    verifyPicPayNotification(
      secret,
      "TransactionUpdateMessage",
      notification,
      secret
    ),
    { merchantChargeId: reference }
  );
});

test("PicPay webhook does not grant payment access based on status", () => {
  for (const status of ["PAID", "REFUNDED", "DENIED"]) {
    const result = verifyPicPayNotification(
      secret,
      "TransactionUpdateMessage",
      {
        type: "PAYMENT",
        data: { merchantChargeId: reference, status },
      },
      secret
    );
    assert.deepEqual(result, { merchantChargeId: reference });
    assert.equal("paid" in result, false);
    assert.equal("status" in result, false);
  }
});

test("PicPay webhook rejects tokens, other events and invalid references", () => {
  const attempts: [unknown, unknown, unknown, string][] = [
    ["wrong-webhook-token", "TransactionUpdateMessage", notification, secret],
    [secret, "Challenge3dsUpdateMessage", notification, secret],
    [secret, "TransactionUpdateMessage", { type: "OTHER", data: {} }, secret],
    [
      secret,
      "TransactionUpdateMessage",
      { type: "PAYMENT", data: { merchantChargeId: "../escape" } },
      secret,
    ],
    [secret, "TransactionUpdateMessage", notification, ""],
    [null, "TransactionUpdateMessage", notification, secret],
  ];
  for (const [authorization, eventType, body, expected] of attempts)
    assert.throws(
      () => verifyPicPayNotification(authorization, eventType, body, expected),
      { code: "BILLING_WEBHOOK_INVALID" }
    );
});
