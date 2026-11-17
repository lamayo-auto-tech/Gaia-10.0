// Preview distribution is intentionally separate from GAIA production.
// Only candidate binaries from exactly the current Git checkout are accepted.
// This does NOT qualify an unsigned installer for commercial use.
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {copyFile,mkdir,readFile,stat,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {basename,resolve,join} from "node:path";

const cwd=process.cwd();
const checkoutUiCompiled=process.env.GAIA_CANDIDATE_COMMERCE_PREVIEW==="true";
const guestCheckoutReleaseApproved=process.env.GAIA_GUEST_CHECKOUT_VERIFIED==="true";
const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const pkg=JSON.parse(await readFile("package.json","utf8"));
const fileName=`gaia-${pkg.version}-candidate-${commit.slice(0,12)}-windows-x64.exe`;
if(!/^gaia-[0-9.]+-candidate-[a-f0-9]{12}-windows-x64\.exe$/.test(fileName))
  throw Error("CANDIDATE_FILENAME_INVALID");
const src=resolve(cwd,fileName);
const meta=JSON.parse(await readFile(src+".build.json","utf8"));
const digest=(await readFile(src+".sha256","utf8")).split(/\s+/)[0]?.toLowerCase();
const bytes=(await stat(src)).size;
if(bytes<50*1024*1024 || bytes>1024*1024*1024 ||
   meta.version!==pkg.version || meta.sourceCommit!==commit ||
   meta.buildPlatform!=="linux" ||
   meta.windowsExecutionValidated!==false ||
   meta.signed!==false ||
   digest!==meta.sha256 || !/^[a-f0-9]{64}$/.test(digest))
  throw Error("CANDIDATE_UNVALIDATED_MANIFEST_INVALID");
const hash=createHash("sha256");
for await(const chunk of createReadStream(src)) hash.update(chunk);
if(hash.digest("hex")!==digest)throw Error("CANDIDATE_CHECKSUM_MISMATCH");

const dir=join(cwd,".local","gaia-candidate-preview");
await mkdir(dir,{recursive:true});
const safe=basename(fileName);
await copyFile(src,join(dir,safe));
await writeFile(join(dir,safe+".sha256"),digest+"  "+safe+"\n");
const manifest={
  schema:"gaia.candidate.preview.v1",
  name:safe,version:pkg.version,sourceCommit:commit,
  sha256:digest,sizeBytes:bytes,
  codeSigned:false,windowsExecutionValidated:false,
  // True means the candidate was compiled with a live Wallet checkout UI.
  // The server still independently controls whether a payment is accepted.
  commercialBillingEnabled:checkoutUiCompiled,
  checkoutUiCompiled,
  mayInitiateRealWalletCharges:checkoutUiCompiled&&guestCheckoutReleaseApproved,
  prepaidEntitlementSupport:checkoutUiCompiled,
  licenseIssuanceEnabled:false,
  intendedUse:guestCheckoutReleaseApproved?"guest-wallet-evaluation":"isolated-no-charge-test-only",
  disclaimer:guestCheckoutReleaseApproved
    ? "CANDIDATE NAO ASSINADO. Checkout Wallet pode gerar cobrancas reais; sem homologacao nativa."
    : "EXPERIENCIA SEM CONTA COMERCIAL EM TESTE. PAGAMENTOS DESATIVADOS ate validar recuperacao, licenca e antifraude."
};
await writeFile(join(dir,"candidate.json"),JSON.stringify(manifest,null,2)+"\n");
const title=guestCheckoutReleaseApproved?"GAIA Free + Premium | Windows Candidate":"GAIA Candidate | Compra sem cadastro em teste";
const billingNotice=checkoutUiCompiled&&guestCheckoutReleaseApproved
  ? `<p><strong>ATENÇÃO: ESTA VERSÃO INCLUI CHECKOUT PICPAY WALLET.</strong></p>
     <p>O GAIA inicia em modo Free. Quem criar uma conta comercial e confirmar
     voluntariamente uma contratação pode gerar uma COBRANÇA REAL no PicPay.
     Os planos são pré-pagos por 30 dias, sem renovação automática.
     O servidor confirma o pagamento antes de liberar recursos premium.</p>
     <p>Esta versão de avaliação NÃO tem assinatura digital Authenticode nem
     homologação de instalação em Windows nativo. Não utilize compras
     involuntárias, não insira suas chaves em computador de terceiros e
     confira as condições comerciais antes de pagar.</p>`
  : `<p>Esta versão demonstra o fluxo de planos sem criar conta comercial.
     Checkout não habilitado: a recuperação da identidade, antifraude e
     emissão de licença ainda precisam ser homologadas. Não insira CPF
     ou tente gerar cobrança neste Candidate experimental.</p>`;
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${title}</title>
<style>body{background:#0b1020;color:#ecf3ff;font:16px system-ui;
max-width:760px;margin:8vh auto;padding:25px;line-height:1.65}
h1{color:#80ebdb}section{background:#161f35;padding:24px;border:1px solid #36505d;border-radius:14px}
a{color:#8cebdc}code{overflow-wrap:anywhere}strong{color:#ffce83}</style></head>
<body><h1>GAIA Candidate</h1><section>
<p><strong>VERSÃO DE AVALIAÇÃO NÃO ASSINADA.</strong></p>
${billingNotice}
<p>Compilação cruzada em Linux. Sem assinatura Authenticode e sem execução
validada em Windows nesta compilação.</p>
<p><a href="./${safe}" download>Baixar GAIA Candidate (.exe)</a></p>
<p>Tamanho: ${bytes} bytes<br>Versão: ${pkg.version}<br>
Commit: <code>${commit}</code><br>SHA-256: <code>${digest}</code></p>
<p>Não substitua a versão estável 1.4.0. Use somente um ambiente de testes isolado.</p>
<p><a href="candidate.json">Manifesto técnico</a> ·
<a href="${safe}.sha256">Hash do arquivo</a> ·
<a href="https://gaia-site-staging.onrender.com/">Site principal do GAIA</a></p>
</section></body></html>`;
await writeFile(join(dir,"index.html"),html);
console.log("CANDIDATE_PREVIEW_CHECKSUM_VERIFIED",digest,"SOURCE",commit,"BYTES",bytes,"WALLET_UI",checkoutUiCompiled);
