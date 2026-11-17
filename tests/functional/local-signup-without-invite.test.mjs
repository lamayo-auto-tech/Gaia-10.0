import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const app=readFileSync(new URL("../../client/src/App.tsx",import.meta.url),"utf8");
const routes=readFileSync(new URL("../../server/src/http/product.ts",import.meta.url),"utf8");
const auth=readFileSync(new URL("../../server/src/modules/auth/application.ts",import.meta.url),"utf8");
const contract=JSON.parse(readFileSync(new URL("../../shared/contracts/openapi.yaml",import.meta.url),"utf8"));

test("local signup permits blank invite and uses a personal workspace",()=>{
  const form=app.split('label={t("Código do convite (opcional)")}')[1]?.split("</Field>")[0];
  assert.ok(form,"optional invite field must appear in registration");
  assert.match(form,/name="invitationCode"/);
  assert.doesNotMatch(form,/\brequired\b/);
  assert.match(app,/\? \{ invitationCode: invitation \}/);
  assert.match(app,/: \{ workspaceName: value\(f, "name"\) \}/);
  assert.match(app,/Criar conta gratuita/);
});

test("local no-invite registration creates isolated owned workspace, not installation owner",()=>{
  assert.match(routes,/req\.ip \?\? "local",\s*!web/);
  assert.match(auth,/allowLocalSelfRegistration = false/);
  assert.match(auth,/!allowLocalSelfRegistration \|\| !input\.workspaceName/);
  assert.match(auth,/if \(first \|\| !input\.invitationCode\) \{/);
  assert.match(auth,/gaia_business\.create_workspace\(\$1,\$2\)/);
  assert.match(auth,/this\.workspaces\.acceptWithClient\(/);
  assert.match(auth,/if \(first\)\s*await client\.query\(\s*"UPDATE gaia_identity\.installation SET owner_user_id=/);
  assert.match(routes,/verifyPreauth\(cookies\(req\)\.gaia_preauth/);
});

test("signup contract accepts either isolated workspace or valid invitation, never both",()=>{
  const schema=contract.components.schemas.RegisterRequest;
  assert.deepEqual(schema.required,["name","email","password"]);
  assert.equal(schema.oneOf.length,2);
  assert.deepEqual(schema.oneOf.map(variant=>variant.required[0]).sort(),["invitationCode","workspaceName"]);
  assert.equal(schema.properties.invitationCode.minLength,43);
  assert.equal(schema.additionalProperties,false);
});
