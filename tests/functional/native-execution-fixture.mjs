import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
export const accountId = "987654321012345678";
const campaignId = "887654321012345678";
const groupId = "787654321012345678";
const adId = "687654321012345678";
const pinId = "587654321012345678";
export const draft = () => ({
  provider: "pinterest_ads",
  format: "CONSIDERATION",
  accountId,
  name: "Native execution fixture",
  currency: "BRL",
  configuration: {
    groupName: "Existing Pin group",
    adName: "Owned existing Pin",
    pinId,
    locationCodes: ["BR"],
    dailyBudgetMicros: "123450000",
    bidMicros: "250000",
    startTime: 1_800_000_000,
    endTime: 1_800_086_400,
  },
});
export async function fixture(options = {}) {
  const calls = [];
  let writes = 0,
    pinOwner = true;
  const account = {
    id: accountId,
    name: "Pinterest fixture",
    currency: "BRL",
    time_zone: "America/Sao_Paulo",
  };
  const campaign = {
    id: campaignId,
    ad_account_id: accountId,
    objective_type: "CONSIDERATION",
    is_campaign_budget_optimization: false,
    status: "PAUSED",
  };
  const group = {
    id: groupId,
    ad_account_id: accountId,
    campaign_id: campaignId,
    budget_type: "DAILY",
    budget_in_micro_currency: 123450000,
    bid_in_micro_currency: 250000,
    billable_event: "CLICKTHROUGH",
    bid_strategy_type: "MAX_BID",
    status: "PAUSED",
  };
  const ad = {
    id: adId,
    ad_account_id: accountId,
    campaign_id: campaignId,
    ad_group_id: groupId,
    pin_id: pinId,
    creative_type: "REGULAR",
    status: "PAUSED",
  };
  const resources = { campaigns: campaign, ad_groups: group, ads: ad };
  const f = await commercialFixture(async (raw, init = {}) => {
    const url = new URL(raw),
      method = init.method ?? "GET";
    assert.equal(url.origin, "https://api.pinterest.com");
    calls.push({ path: url.pathname, method });
    if (method !== "GET") {
      writes += 1;
      const body = JSON.parse(init.body),
        kind = url.pathname.split("/").at(-1);
      assert.equal(body.length, 1);
      assert.ok(resources[kind]);
      if (method === "PATCH") {
        assert.equal(body[0].id, resources[kind].id);
        Object.assign(resources[kind], body[0]);
      }
      if (options.timeoutOnWrite === writes)
        throw new Error("controlled timeout after accepting write");
      return Response.json({
        items: [
          {
            data: resources[kind],
            ...(kind === "ads" ? {} : { exceptions: [] }),
          },
        ],
      });
    }
    if (url.pathname === "/v5/ad_accounts")
      return Response.json({ items: [account], bookmark: null });
    if (url.pathname === `/v5/ad_accounts/${accountId}`)
      return Response.json(account);
    if (url.pathname === `/v5/pins/${pinId}`)
      return Response.json({
        id: pinId,
        is_owner: pinOwner,
        is_standard: true,
        creative_type: "REGULAR",
      });
    if (url.pathname === "/v5/resources/targeting/LOCATION")
      return Response.json([{ BR: "Brazil" }]);
    if (url.pathname.endsWith("/campaigns/analytics"))
      return Response.json([
        {
          CAMPAIGN_ID: campaignId,
          TOTAL_IMPRESSION: "9007199254740993",
          TOTAL_CLICKTHROUGH: "23",
          SPEND_IN_MICRO_DOLLAR: "1000001",
        },
      ]);
    for (const [kind, resource] of Object.entries(resources)) {
      if (
        url.pathname === `/v5/ad_accounts/${accountId}/${kind}/${resource.id}`
      )
        return Response.json(resource);
    }
    assert.fail("Unexpected controlled Pinterest request: " + url.pathname);
  });
  await f.product.nativeWorker.stop();
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "owner", operation);
  const integration = await run(t =>
    f.product.connections.save(
      t,
      {
        provider: "pinterest_ads",
        label: "Native Pinterest fixture",
        accessToken: "native-test-vault-token",
        accountId,
      },
      randomUUID()
    )
  );
  await f.product.connections.verify(
    f.actor,
    f.workspace,
    integration.id,
    integration.version
  );
  const { canManageGlobal, globalKillSwitch, ...policy } = await run(t =>
    f.product.policies.get(t)
  );
  void canManageGlobal;
  void globalKillSwitch;
  await run(t =>
    f.product.policies.update(
      t,
      {
        ...policy,
        killSwitch: false,
        workspaceDailyCapMinor: "1000000",
        campaignDailyCapMinor: "100000",
        accountDailyCaps: [
          {
            provider: "pinterest_ads",
            accountId,
            currency: "BRL",
            dailyCapMinor: "1000000",
          },
        ],
      },
      randomUUID()
    )
  );
  await run(t => f.product.policies.globalSwitch(t, false, randomUUID()));
  const create = (key = randomUUID()) =>
    run(t =>
      f.product.nativeExecution.create(
        t,
        { integrationId: integration.id, draft: draft() },
        key
      )
    );
  const review = (destination, action = "publish", extra = {}) =>
    f.product.nativeExecution.review(f.actor, f.workspace, destination.id, {
      version: destination.version,
      action,
      budgetMinor: null,
      from: null,
      to: null,
      ...extra,
    });
  const approve = (destination, approval, key = randomUUID()) =>
    run(t =>
      f.product.nativeExecution.approve(
        t,
        destination.id,
        {
          approvalId: approval.approvalId,
          confirmation: approval.confirmation,
        },
        key
      )
    );
  const destination = async id =>
    (
      await f.admin.query(
        "SELECT * FROM gaia_business.native_destinations WHERE workspace_id=$1 AND id=$2",
        [f.workspace, id]
      )
    ).rows[0];
  const job = id => run(t => f.product.nativeExecution.job(t, id));
  return {
    ...f,
    run,
    integration,
    create,
    review,
    approve,
    destination,
    job,
    calls,
    writes: () => writes,
    pinOwnership: value => {
      pinOwner = value;
    },
  };
}
