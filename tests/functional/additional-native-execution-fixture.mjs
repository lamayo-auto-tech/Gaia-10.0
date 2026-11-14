import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { additionalFixture } from "./additional-native-fixtures.mjs";
import { linkedinFixture } from "./linkedin-native-fixture.mjs";
import { tiktokTrafficFixture } from "./tiktok-traffic-fixture.mjs";
export async function additionalExecutionFixture(provider) {
  const protocol =
    provider === "linkedin_ads"
      ? linkedinFixture()
      : provider === "tiktok_ads"
        ? tiktokTrafficFixture()
        : additionalFixture(provider);
  const f = await commercialFixture(protocol.transport),
    run = fn => f.product.store.run(f.actor, f.workspace, "owner", fn),
    input = protocol.input,
    secret = protocol.secret;
  const integration = await run(t =>
    f.product.connections.save(
      t,
      {
        provider,
        label: "Additional native integration fixture",
        accessToken: secret.accessToken,
        ...(provider === "linkedin_ads" ? {} : { accountId: input.accountId }),
      },
      randomUUID()
    )
  );
  const timeZone =
    provider === "spotify_ads" || provider === "linkedin_ads"
      ? "UTC"
      : "America/Sao_Paulo";
  await f.admin.query(
    "UPDATE gaia_business.integrations SET status='connected',accounts=$3 WHERE workspace_id=$1 AND id=$2",
    [
      f.workspace,
      integration.id,
      JSON.stringify([
        {
          id: input.accountId,
          name: "Owned native fixture account",
          currency: input.currency,
          timeZone,
        },
      ]),
    ]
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
        currency: input.currency,
        killSwitch: false,
        workspaceDailyCapMinor: "100000",
        campaignDailyCapMinor: "20000",
        accountDailyCaps: [
          {
            provider,
            accountId: input.accountId,
            currency: input.currency,
            dailyCapMinor: "100000",
          },
        ],
      },
      randomUUID()
    )
  );
  await run(t => f.product.policies.globalSwitch(t, false, randomUUID()));
  const destination = await run(t =>
    f.product.nativeExecution.create(
      t,
      { integrationId: integration.id, draft: input },
      randomUUID()
    )
  );
  const current = () =>
    run(t => f.product.nativeExecution.row(t, destination.id));
  const queue = async (action = "publish", overrides = {}) => {
    const d = await current();
    const r = await f.product.nativeExecution.review(
      f.actor,
      f.workspace,
      d.id,
      {
        version: d.version,
        action,
        budgetMinor: null,
        from: action === "sync_metrics" ? "2026-01-01" : null,
        to: action === "sync_metrics" ? "2026-01-03" : null,
        ...overrides,
      }
    );
    const key = randomUUID(),
      body = { approvalId: r.approvalId, confirmation: r.confirmation };
    const job = await run(t =>
      f.product.nativeExecution.approve(t, d.id, body, key)
    );
    return { job, key, body };
  };
  return {
    ...f,
    protocol,
    run,
    integration,
    destination,
    current,
    queue,
    job: id => run(t => f.product.nativeExecution.job(t, id)),
  };
}
