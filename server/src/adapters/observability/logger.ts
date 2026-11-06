const allowed = new Set([
  "role",
  "port",
  "code",
  "request_id",
  "status",
  "duration_ms",
  "schema_version",
]);

/** Restrict logs to operational fields, never arbitrary errors or bodies. */
export function log(
  event: string,
  fields: Record<string, unknown> = {},
  level: "info" | "error" = "info"
) {
  if (process.env.LOG_LEVEL === "error" && level === "info") return;
  const safe = Object.fromEntries(
    Object.entries(fields).filter(
      ([key, value]) =>
        allowed.has(key) &&
        ["string", "number", "boolean"].includes(typeof value)
    )
  );
  process.stdout.write(
    JSON.stringify({ time: new Date().toISOString(), level, event, ...safe }) +
      "\n"
  );
}
