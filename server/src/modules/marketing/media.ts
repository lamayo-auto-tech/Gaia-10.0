import { createHash, randomUUID } from "node:crypto";
import type { Actor, Tenant } from "../../adapters/postgres/transactions.js";
import { MediaFiles, imageDimensions } from "../../adapters/media/files.js";
import { Workspaces } from "../workspaces/application.js";
import { ApplicationError } from "../../domain/errors.js";
import { normalizedName } from "../workspaces/domain.js";
interface Row {
  id: string;
  name: string;
  content_type: "image/png" | "image/jpeg";
  bytes: number;
  width: number;
  height: number;
  sha256: string;
  created_at: Date;
}
const dto = (r: Row) => ({
  id: r.id,
  name: r.name,
  contentType: r.content_type,
  bytes: r.bytes,
  width: r.width,
  height: r.height,
  sha256: r.sha256,
  createdAt: r.created_at.toISOString(),
});
export class Media {
  constructor(
    private readonly workspaces: Workspaces,
    private readonly files: MediaFiles
  ) {}
  async list(t: Tenant) {
    return {
      items: (
        await t.client.query<Row>(
          "SELECT * FROM gaia_business.media_assets WHERE workspace_id=$1 ORDER BY created_at DESC,id LIMIT 100",
          [t.workspaceId]
        )
      ).rows.map(dto),
    };
  }
  async upload(
    actor: Actor,
    workspaceId: string,
    bytes: Buffer,
    type: string,
    name: string,
    key: string
  ) {
    const dimensions = imageDimensions(bytes, type),
      label = normalizedName(name),
      hash = createHash("sha256").update(bytes).digest("hex"),
      id = randomUUID();
    let written = false;
    try {
      return await this.workspaces.store.run(
        actor,
        workspaceId,
        "editor",
        async t =>
          this.workspaces.mutation(
            t,
            "media.upload",
            key,
            { hash, type, name: label },
            async () => {
              const same = (
                await t.client.query<Row>(
                  "SELECT * FROM gaia_business.media_assets WHERE workspace_id=$1 AND sha256=$2",
                  [workspaceId, hash]
                )
              ).rows[0];
              if (same) return dto(same);
              const size = (
                await t.client.query<{ n: number; bytes: string }>(
                  "SELECT count(*)::int AS n,coalesce(sum(bytes),0)::text AS bytes FROM gaia_business.media_assets WHERE workspace_id=$1",
                  [workspaceId]
                )
              ).rows[0]!;
              if (
                size.n >= 100 ||
                BigInt(size.bytes) + BigInt(bytes.length) > 104857600n
              )
                throw new ApplicationError("POLICY_BLOCKED");
              await this.files.put(workspaceId, id, bytes);
              written = true;
              const row = (
                await t.client.query<Row>(
                  "INSERT INTO gaia_business.media_assets(workspace_id,id,name,content_type,bytes,width,height,sha256,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
                  [
                    workspaceId,
                    id,
                    label,
                    type,
                    bytes.length,
                    dimensions.width,
                    dimensions.height,
                    hash,
                    actor.userId,
                  ]
                )
              ).rows[0]!;
              await this.workspaces.audit.append(t, "media.uploaded", id, {
                bytes: bytes.length,
                contentType: type,
              });
              return dto(row);
            }
          )
      );
    } catch (error) {
      if (written) await this.files.remove(workspaceId, id);
      throw error;
    }
  }
  async fetch(t: Tenant, id: string) {
    const row = (
      await t.client.query<Row>(
        "SELECT * FROM gaia_business.media_assets WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    const bytes = await this.files.get(t.workspaceId, id);
    if (
      bytes.length !== row.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== row.sha256
    )
      throw new ApplicationError("MEDIA_INVALID");
    return { asset: dto(row), bytes };
  }
}
