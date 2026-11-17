import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
const benefits=read("client/src/features/PlanBenefits.tsx");
const inventory=read("client/src/features/Inventory.tsx");
const operations=read("client/src/features/Operations.tsx");
const web=read("website/index.html");
const css=read("website/assets/customer-site.css");
const access=read("client/src/features/commerceAccess.ts");
const app=read("client/src/App.tsx");

test("GAIA Windows shows exact four-tier prices, itemized features and limits",()=>{
  for(const [plan,price] of [["free","R$ 0"],["starter","R$ 39,90"],
    ["pro","R$ 79,90"],["studio","R$ 159,90"]]){
    assert.ok(benefits.includes('id:"'+plan+'"'),plan+" missing");
    assert.ok(benefits.includes('amount:"'+price+'"'),plan+" price missing");
  }
  assert.match(benefits,/plan\.features\.map\(/);
  assert.match(benefits,/plan\.limitation/);
  assert.match(benefits,/30 dias de acesso pré-pago/);
  assert.match(benefits,/sem renovação automática/);
  assert.match(benefits,/créditos de IA/);
});
test("External inventory is described accurately as read-only Pro with supported platforms",()=>{
  assert.match(inventory,/Para que serve o Inventário externo/);
  assert.match(inventory,/GAIA Pro ou Studio/);
  assert.match(inventory,/Meta Ads/);
  assert.match(inventory,/Google Ads/);
  assert.match(inventory,/Pinterest Ads/);
  assert.match(inventory,/Somente leitura/);
  assert.match(inventory,/50 páginas de até 100 campanhas/);
  assert.match(access,/inventory:"pro"/);
});
test("Unified operations state 20-plan limit, Meta Google control and explicit approvals",()=>{
  assert.match(operations,/Para que servem as Operações unificadas/);
  assert.match(operations,/Até 20 planos por revisão/);
  assert.match(operations,/Meta Ads e Google Ads/);
  assert.match(operations,/GAIA Studio/);
  assert.match(operations,/confirme explicitamente cada lote/);
  assert.match(access,/operations:"studio"/);
});
test("GAIA site exposes same four tiers and limits plus tool purposes",()=>{
  for(const [name,price] of [["FREE","R$ 0"],["STARTER","R$ 39,90"],
    ["PRO","R$ 79,90"],["STUDIO","R$ 159,90"]]){
    assert.ok(web.includes("GAIA "+name),name);
    assert.ok(web.includes(price),price);
  }
  assert.match(web,/customer-plan-grid/);
  assert.match(web,/customer-tools-detail/);
  assert.match(web,/Inventário externo: veja campanhas fora do GAIA/);
  assert.match(web,/Operações unificadas: ações em várias campanhas/);
  assert.match(web,/Sem renovação automática|sem renovação automática/);
  assert.match(web,/Meta Ads, Google Ads e Pinterest Ads/);
  assert.match(web,/até 20 planos por revisão/);
  assert.match(web,/operações externas dependem da conexão/i);
  assert.match(css,/\.customer-plan-grid/);
  assert.match(css,/@media\(max-width:700px\)/);
});

test("Free users see precise premium tool specifications before purchase without bypassing gates",()=>{
  assert.match(app,/page==="inventory" && \(/);
  assert.match(app,/Inventário externo: o que oferece\?/);
  assert.match(app,/GAIA Pro e Studio/);
  assert.match(app,/page==="operations" && \(/);
  assert.match(app,/Operações unificadas: o que oferece\?/);
  assert.match(app,/GAIA Studio/);
  assert.match(app,/\{restricted \? \(/);
  assert.match(app,/commerceAllowed\(minimum\)/);
  assert.match(app,/Conhecer planos e desbloquear/);
});
