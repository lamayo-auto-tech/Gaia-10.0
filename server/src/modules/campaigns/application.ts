import { uuid } from "../auth/domain.js";
import { requireBillingAccess } from "../billing/guard.js";
import { randomUUID } from "node:crypto";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { Workspaces } from "../workspaces/application.js";
import { normalizedName } from "../workspaces/domain.js";
export interface CampaignInput {
  name: string;
  objective: string;
  channel: string;
  budgetMinor: string;
  currency: string;
  audience: string;
  notes: string;
  startsOn: string | null;
  endsOn: string | null;
}
interface Row {
  id: string;
  name: string;
  objective: string;
  channel: string;
  budget_minor: string;
  currency: string;
  audience: string;
  notes: string;
  starts_on: string | null;
  ends_on: string | null;
  status: string;
  version: number;
  created_at: Date;
  cursor_date: string;
  updated_at: Date;
}
const fields =
  "id,name,objective,channel,budget_minor::text,currency,audience,notes,starts_on::text,ends_on::text,status,version,created_at,updated_at,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS cursor_date";
const dto = (r: Row) => ({
  id: r.id,
  name: r.name,
  objective: r.objective,
  channel: r.channel,
  budgetMinor: r.budget_minor,
  currency: r.currency,
  audience: r.audience,
  notes: r.notes,
  startsOn: r.starts_on,
  endsOn: r.ends_on,
  status: r.status,
  version: r.version,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});
export class Campaigns {
  constructor(private readonly workspaces: Workspaces) {}
  async list(t: Tenant, before?: string) {
    let cursor: null | { date: string; id: string } = null;
    if (before) {
      try {
        cursor = JSON.parse(Buffer.from(before, "base64url").toString());
        if (
          !cursor ||
          !Number.isFinite(Date.parse(cursor.date)) ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3,6}Z$/.test(
            cursor.date
          ) ||
          uuid(cursor.id) !== cursor.id
        )
          throw 0;
      } catch {
        throw new ApplicationError("INVALID_INPUT");
      }
    }
    const rows = (
      await t.client.query<Row>(
        `SELECT ${fields} FROM gaia_business.campaigns WHERE workspace_id=$1 AND ($2::timestamptz IS NULL OR (created_at,id)<($2,$3::uuid)) ORDER BY created_at DESC,id DESC LIMIT 51`,
        [t.workspaceId, cursor?.date ?? null, cursor?.id ?? null]
      )
    ).rows;
    const page = rows.slice(0, 50),
      last = page.at(-1);
    return {
      items: page.map(dto),
      nextCursor:
        rows.length > 50 && last
          ? Buffer.from(
              JSON.stringify({
                date: last.cursor_date,
                id: last.id,
              })
            ).toString("base64url")
          : null,
    };
  }
  async save(
    t: Tenant,
    input: CampaignInput,
    key: string,
    id?: string,
    version?: number
  ) {
    if (!id) await requireBillingAccess(t);
    if (
      id &&
      (
        await t.client.query(
          "SELECT 1 FROM gaia_business.campaign_plans WHERE workspace_id=$1 AND campaign_id=$2",
          [t.workspaceId, id]
        )
      ).rowCount
    )
      throw new ApplicationError("ACTION_NOT_ALLOWED");
    const body = { ...input, name: normalizedName(input.name) };
    if (
      !/^\d{1,12}$/.test(body.budgetMinor) ||
      BigInt(body.budgetMinor) > 100000000000n ||
      (body.endsOn && body.startsOn && body.endsOn < body.startsOn)
    )
      throw new ApplicationError("INVALID_INPUT");
    return this.workspaces.mutation(
      t,
      "campaign.save:" + (id ?? "new"),
      key,
      { ...body, version: version ?? null },
      async () => {
        const campaignId = id ?? randomUUID();
        const values = [
          body.name,
          body.objective,
          body.channel,
          body.budgetMinor,
          body.currency,
          body.audience,
          body.notes,
          body.startsOn,
          body.endsOn,
          t.workspaceId,
          campaignId,
        ];
        const result = id
          ? await t.client.query<Row>(
              `UPDATE gaia_business.campaigns SET name=$1,objective=$2,channel=$3,budget_minor=$4,currency=$5,audience=$6,notes=$7,starts_on=$8,ends_on=$9,version=version+1,updated_at=now() WHERE workspace_id=$10 AND id=$11 AND version=$12 AND status='draft' RETURNING ${fields}`,
              [...values, version]
            )
          : await t.client.query<Row>(
              `INSERT INTO gaia_business.campaigns(name,objective,channel,budget_minor,currency,audience,notes,starts_on,ends_on,workspace_id,id,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING ${fields}`,
              [...values, t.actor.userId]
            );
        if (!result.rows[0]) throw new ApplicationError("CONFLICT");
        await this.workspaces.audit.append(
          t,
          id ? "campaign.updated" : "campaign.created",
          campaignId,
          { name: body.name }
        );
        return dto(result.rows[0]);
      }
    );
  }
  async archive(t: Tenant, id: string, version: number, key: string) {
    if (
      (
        await t.client.query(
          "SELECT 1 FROM gaia_business.campaign_plans WHERE workspace_id=$1 AND campaign_id=$2",
          [t.workspaceId, id]
        )
      ).rowCount
    )
      throw new ApplicationError("ACTION_NOT_ALLOWED");
    return this.workspaces.mutation(
      t,
      "campaign.archive:" + id,
      key,
      { version },
      async () => {
        const result = await t.client.query<Row>(
          `UPDATE gaia_business.campaigns SET status=CASE status WHEN 'draft' THEN 'archived' ELSE 'draft' END,version=version+1,updated_at=now() WHERE workspace_id=$1 AND id=$2 AND version=$3 RETURNING ${fields}`,
          [t.workspaceId, id, version]
        );
        if (!result.rows[0]) throw new ApplicationError("CONFLICT");
        await this.workspaces.audit.append(t, "campaign.status_changed", id, {
          status: result.rows[0].status,
        });
        return dto(result.rows[0]);
      }
    );
  }
}
