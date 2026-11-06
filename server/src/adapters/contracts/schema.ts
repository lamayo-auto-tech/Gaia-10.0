import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { ApplicationError } from "../../domain/errors.js";

export const contract = JSON.parse(
  readFileSync(resolve("shared/contracts/openapi.yaml"), "utf8")
);
const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats.default(ajv);
const schemas = JSON.parse(
  JSON.stringify(contract.components.schemas).replaceAll(
    "#/components/schemas/",
    "#/$defs/"
  )
);
ajv.addSchema({ $id: "urn:gaia:contract", $defs: schemas });
export type SchemaName = keyof components["schemas"];
const validators = Object.fromEntries(
  Object.keys(schemas).map(name => [
    name,
    ajv.compile({ $ref: "urn:gaia:contract#/$defs/" + name }),
  ])
);
export function conforms(name: SchemaName, data: unknown): boolean {
  return Boolean(validators[name]?.(data));
}
export function input<Name extends SchemaName>(
  name: Name,
  data: unknown
): components["schemas"][Name] {
  const validate = validators[name];
  if (!validate || !validate(data)) {
    const fields: Record<string, string> = {};
    const known = schemas[name]?.properties ?? {};
    for (const error of validate?.errors ?? []) {
      const key =
        error.instancePath.split("/")[1] ||
        (error.keyword === "required"
          ? String(error.params.missingProperty)
          : "");
      if (key && Object.hasOwn(known, key))
        fields[key] = "Confira este campo e siga as orientações abaixo dele.";
    }
    throw new ApplicationError("INVALID_INPUT", fields);
  }
  return data as components["schemas"][Name];
}
