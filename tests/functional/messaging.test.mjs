import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
let f, connection, contact, plan, meta;
let sent = 0,
  fail = false,
  race = false;
const appSecret = "a".repeat(32),
  day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
const run = (access, op) =>
  f.product.store.run(f.actor, f.workspace, access, op);
async function transport(url, init) {
  if (url.includes("/me/adaccounts"))
    return Response.json({
      data: [
        {
          id: "act_123",
          name: "Meta fixture",
          currency: "BRL",
          timezone_name: "America/Sao_Paulo",
        },
      ],
    });
  if (url.includes("/phone_numbers"))
    return Response.json({
      data: [
        {
          id: "123456789",
          display_phone_number: "+5511999999999",
          verified_name: "Fixture Business",
          code_verification_status: "VERIFIED",
        },
      ],
    });
  if (url.includes("/message_templates"))
    return Response.json({
      data: [
        {
          id: "100",
          name: "notification_fixture",
          language: "pt_BR",
          status: "APPROVED",
          components: [{ type: "BODY", text: "Aviso: {{1}}. Resposta: {{2}}" }],
        },
        {
          id: "101",
          name: "rejected",
          language: "pt_BR",
          status: "REJECTED",
          components: [{ type: "BODY", text: "Do not use" }],
        },
        {
          id: "102",
          name: "media",
          language: "pt_BR",
          status: "APPROVED",
          components: [
            { type: "HEADER", format: "IMAGE" },
            { type: "BODY", text: "Do not use" },
          ],
        },
      ],
    });
  if (url.endsWith("/messages")) {
    sent++;
    assert.equal(
      new Headers(init.headers).get("Authorization"),
      "Bearer fixture-whatsapp-token"
    );
    const body = JSON.parse(init.body);
    assert.equal(body.messaging_product, "whatsapp");
    assert.equal(body.type, "template");
    assert.equal(body.to, "5511999999999");
    if (fail) throw new Error("Unknown delivery");
    if (race) {
      race = false;
      const event = webhook({
        statuses: [
          {
            id: "wamid.fixture_" + sent,
            status: "delivered",
            timestamp: "12345",
          },
        ],
      });
      await f.product.messaging.webhook(
        f.workspace,
        connection.id,
        event.bytes,
        event.signature
      );
    }
    return Response.json({ messages: [{ id: "wamid.fixture_" + sent }] });
  }
  throw new Error("Unexpected fixture provider URL");
}
const blueprint = {
  name: "Notification plan",
  goal: "traffic",
  currency: "BRL",
  startsOn: day,
  endsOn: day,
  landingUrl: "https://www.amazon.com.br/",
  summary: "Notification security fixture",
  specialCategory: "NONE",
  platforms: [
    {
      provider: "meta",
      dailyBudgetMinor: "3000",
      groups: [
        {
          name: "Group",
          audience: "Adults",
          audienceMode: "broad",
          ageMin: 18,
          ageMax: 65,
          countryCodes: ["BR"],
          locationQueries: [],
          maxCpcMinor: "100",
          keywords: [],
          negativeKeywords: [],
          ads: [
            {
              name: "Ad",
              headlines: [
                "Conheça os produtos",
                "Visite nossa loja",
                "Veja a oferta",
              ],
              descriptions: [
                "Confira as opções no site.",
                "Conheça os produtos disponíveis.",
              ],
              primaryText: "Texto de teste",
              callToAction: "LEARN_MORE",
              imageAssetId: null,
            },
          ],
        },
      ],
    },
  ],
};
function webhook(value) {
  const bytes = Buffer.from(
    JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          id: "987654321",
          changes: [
            {
              field: "messages",
              value: { metadata: { phone_number_id: "123456789" }, ...value },
            },
          ],
        },
      ],
    })
  );
  return {
    bytes,
    signature:
      "sha256=" + createHmac("sha256", appSecret).update(bytes).digest("hex"),
  };
}
test.before(async () => {
  f = await commercialFixture(transport);
  connection = await run("editor", t =>
    f.product.connections.save(
      t,
      {
        provider: "whatsapp",
        label: "WhatsApp fixture",
        accessToken: "fixture-whatsapp-token",
        phoneNumberId: "123456789",
        businessAccountId: "987654321",
        appSecret,
        webhookVerifyToken: "fixture-verify-token-2026",
      },
      randomUUID()
    )
  );
  connection = await f.product.connections.verify(
    f.actor,
    f.workspace,
    connection.id,
    connection.version
  );
  assert.equal(connection.status, "connected");
  contact = await run("owner", t =>
    f.product.messaging.saveContact(
      t,
      {
        name: "Recipient fixture",
        phone: "+5511999999999",
        optIn: true,
        consentSource: "Fixture consent form",
        allowApprovals: true,
        password: f.password,
      },
      randomUUID()
    )
  );
  const p = await run("read", t => f.product.policies.get(t)),
    { globalKillSwitch, canManageGlobal, ...update } = p;
  void globalKillSwitch;
  void canManageGlobal;
  await run("owner", t =>
    f.product.policies.update(
      t,
      {
        ...update,
        killSwitch: false,
        accountDailyCaps: [
          {
            provider: "meta",
            accountId: "act_123",
            currency: update.currency,
            dailyCapMinor: update.workspaceDailyCapMinor,
          },
        ],
      },
      randomUUID()
    )
  );
  await run("owner", t =>
    f.product.policies.globalSwitch(t, false, randomUUID())
  );
  meta = await run("editor", t =>
    f.product.connections.save(
      t,
      {
        provider: "meta",
        label: "Meta fixture",
        accessToken: "fixture-meta-token",
      },
      randomUUID()
    )
  );
  meta = await f.product.connections.verify(
    f.actor,
    f.workspace,
    meta.id,
    meta.version
  );
  plan = await run("editor", t =>
    f.product.plans.create(t, blueprint, randomUUID())
  );
  const target = {
    provider: "meta",
    integrationId: meta.id,
    accountId: "act_123",
    pageId: "456",
    pixelId: null,
    groups: [{ groupIndex: 0, locationIds: [], customAudienceIds: [] }],
    credentialVersion: meta.credentialVersion,
    integrationVersion: meta.version,
    account: {
      id: "act_123",
      kind: "account",
      label: "Meta fixture",
      currency: "BRL",
      timeZone: "America/Sao_Paulo",
      countryCode: null,
      resourceType: null,
      usable: true,
    },
    locations: { 0: [] },
  };
  await run("editor", async t => {
    await t.client.query(
      "UPDATE gaia_business.campaign_plans SET state='paused' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, plan.id]
    );
    await t.client.query(
      "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'meta',$3,'act_123','999','paused','3000','BRL',$4,$5)",
      [f.workspace, plan.id, meta.id, target, meta.credentialVersion]
    );
  });
});
test.after(async () => {
  if (f) await f.close();
});
async function review(decisionId = null) {
  return run("editor", t =>
    f.product.messaging.review(t, {
      integrationId: connection.id,
      contactId: contact.id,
      templateId: "100",
      parameters: ["Fixture update", "Abra o GAIA"],
      decisionId,
      approvalParameterIndex: decisionId ? 1 : null,
    })
  );
}
async function enqueue(r, key = randomUUID()) {
  return run("editor", t =>
    f.product.messaging.enqueue(
      t,
      { approvalId: r.approvalId, confirmation: r.confirmation },
      key
    )
  );
}
test("only approved supported templates and current opt-in create one durable message with truthful accepted status", async () => {
  const templates = await f.product.messaging.templates(
    f.actor,
    f.workspace,
    connection.id
  );
  assert.equal(templates.items.length, 1);
  assert.equal(templates.items[0].parameterCount, 2);
  const r = await review(),
    key = randomUUID(),
    queued = await enqueue(r, key),
    same = await enqueue(r, key);
  assert.equal(queued.id, same.id);
  await assert.rejects(enqueue(r), { code: "APPROVAL_EXPIRED" });
  await f.product.messaging.tick();
  const done = await run("read", t =>
    f.product.messaging.notification(t, queued.id)
  );
  assert.equal(done.state, "accepted");
  assert.equal(sent, 1);
  assert.equal(done.externalId, "wamid.fixture_1");
  const db = JSON.stringify(
    (await f.admin.query("SELECT phone FROM gaia_business.contacts")).rows
  );
  assert(!db.includes("+5511999999999"));
  const listed = await run("read", t => f.product.messaging.contacts(t));
  assert.equal(listed.items[0].phone, "+5511999999999");
});
test("delivery updates require a valid HMAC and never regress from read to sent", async () => {
  assert.equal(
    await f.product.messaging.verifyWebhook(
      f.workspace,
      connection.id,
      "subscribe",
      "fixture-verify-token-2026",
      "123456"
    ),
    "123456"
  );
  await assert.rejects(
    f.product.messaging.verifyWebhook(
      f.workspace,
      connection.id,
      "subscribe",
      "incorrect",
      "123456"
    ),
    { code: "PERMISSION_MISSING" }
  );
  // Invalid request shapes are rejected even before integration lookup.
  for (const [mode, token, challenge] of [
    ["invalid", "fixture-verify-token-2026", "123456"],
    ["subscribe", "", "123456"],
    ["subscribe", "x".repeat(4097), "123456"],
    ["subscribe", "fixture-verify-token-2026", "invalid"],
  ]) {
    await assert.rejects(
      f.product.messaging.verifyWebhook(f.workspace, randomUUID(), mode, token, challenge),
      { code: "PERMISSION_MISSING" }
    );
  }
  await assert.rejects(
    f.product.messaging.webhook(f.workspace, randomUUID(), Buffer.alloc(65537), "sha256=" + "0".repeat(64)),
    { code: "PERMISSION_MISSING" }
  );
  const malformed = Buffer.concat([
    Buffer.from('{"object":"whatsapp_business_account","entry":[],"text":"'),
    Buffer.from([0xc3, 0x28]),
    Buffer.from('"}'),
  ]);
  await assert.rejects(
    f.product.messaging.webhook(
      f.workspace, connection.id, malformed,
      "sha256=" + createHmac("sha256", appSecret).update(malformed).digest("hex")
    ),
    { code: "INVALID_INPUT" }
  );
  const forged = webhook({
    statuses: [{ id: "wamid.fixture_1", status: "read", timestamp: "1234" }],
  });
  await assert.rejects(
    f.product.messaging.webhook(
      f.workspace,
      connection.id,
      forged.bytes,
      "sha256=" + "0".repeat(64)
    ),
    { code: "PERMISSION_MISSING" }
  );
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    forged.bytes,
    forged.signature
  );
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    forged.bytes,
    forged.signature
  );
  const regression = webhook({
    statuses: [{ id: "wamid.fixture_1", status: "sent", timestamp: "1235" }],
  });
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    regression.bytes,
    regression.signature
  );
  const items = (await run("read", t => f.product.messaging.list(t))).items;
  assert.equal(items[0].state, "read");
  assert.equal(
    (
      await f.admin.query(
        "SELECT count(*)::int AS n FROM gaia_business.notification_events"
      )
    ).rows[0].n,
    2
  );
});
test("a delivery webhook arriving before the provider acknowledgement is buffered and reconciled", async () => {
  const n = await enqueue(await review());
  race = true;
  await f.product.messaging.tick();
  const result = await run("read", t =>
    f.product.messaging.notification(t, n.id)
  );
  assert.equal(result.state, "delivered");
  assert.equal(
    (
      await f.admin.query(
        "SELECT count(*)::int AS n FROM gaia_business.whatsapp_delivery_inbox"
      )
    ).rows[0].n,
    0
  );
});
test("a signed reply binds phone, contact version, decision snapshot and single-use execution authorization", async () => {
  const id = randomUUID(),
    policy = await run("read", t => f.product.policies.get(t));
  await run("editor", t =>
    t.client.query(
      "INSERT INTO gaia_business.decisions(workspace_id,id,plan_id,action,daily_budget_minor,reason,confidence,state,policy_reasons,model,prompt_version,snapshot,raw_output,created_by,expires_at) VALUES($1,$2,$3,'resume',NULL,'Fixture reviewed recommendation',0.95,'proposed','[]','fixture','fixture',$4,'{}',$5,now()+interval '15 minutes')",
      [
        f.workspace,
        id,
        plan.id,
        { planVersion: plan.version, policyVersion: policy.version },
        f.actor.userId,
      ]
    )
  );
  const r = await review(id);
  assert(r.approvalCodeIncluded);
  const code = /APROVAR [A-Za-z0-9_-]{43}/.exec(r.body)[0];
  const wrong = webhook({
    messages: [{ from: "5511888888888", type: "text", text: { body: code } }],
  });
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    wrong.bytes,
    wrong.signature
  );
  assert.equal(
    (
      await f.admin.query(
        "SELECT count(*)::int AS n FROM gaia_business.marketing_jobs"
      )
    ).rows[0].n,
    0
  );
  const correct = webhook({
    messages: [{ from: "5511999999999", type: "text", text: { body: code } }],
  });
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    correct.bytes,
    correct.signature
  );
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    correct.bytes,
    correct.signature
  );
  const jobs = (
    await f.admin.query("SELECT * FROM gaia_business.marketing_jobs")
  ).rows;
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].operation, "resume");
  assert.equal(jobs[0].session_id, null);
  assert(jobs[0].payload.channelApprovalId);
  await run("editor", t =>
    f.product.execution.check(t, plan.id, jobs[0].payload)
  );
});
test("STOP revokes consent and pending grants; unconfirmed sending is not retried", async () => {
  const r = await review();
  const n = await enqueue(r);
  fail = true;
  await f.product.messaging.tick();
  assert.equal(
    (await run("read", t => f.product.messaging.notification(t, n.id))).state,
    "uncertain"
  );
  const count = sent;
  await f.product.messaging.tick();
  assert.equal(sent, count);
  fail = false;
  const stop = webhook({
    messages: [{ from: "5511999999999", type: "text", text: { body: "SAIR" } }],
  });
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    stop.bytes,
    stop.signature
  );
  const c = (await run("read", t => f.product.messaging.contacts(t))).items[0];
  assert.equal(c.optIn, false);
  assert.equal(c.allowApprovals, false);
  await f.product.messaging.webhook(
    f.workspace,
    connection.id,
    stop.bytes,
    stop.signature
  );
  const replay = (await run("read", t => f.product.messaging.contacts(t)))
    .items[0];
  assert.equal(replay.version, c.version);
  await assert.rejects(review(), { code: "CONFLICT" });
  const job = (
    await f.admin.query(
      "SELECT payload FROM gaia_business.marketing_jobs LIMIT 1"
    )
  ).rows[0];
  await assert.rejects(
    run("editor", t => f.product.execution.check(t, plan.id, job.payload)),
    { code: "APPROVAL_EXPIRED" }
  );
});
