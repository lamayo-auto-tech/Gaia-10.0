import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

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
const validators = {
  Live: ajv.compile({ $ref: "urn:gaia:contract#/$defs/Live" }),
  Ready: ajv.compile({ $ref: "urn:gaia:contract#/$defs/Ready" }),
  Problem: ajv.compile({ $ref: "urn:gaia:contract#/$defs/Problem" }),
};
export function conforms(
  name: "Live" | "Ready" | "Problem",
  data: unknown
): boolean {
  return Boolean(validators[name](data));
}
