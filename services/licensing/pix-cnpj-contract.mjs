import { assessProviderSettlement, windowsPrepaidQuote } from "./payment-provider-contract.mjs";

// Pure TEST-ONLY Pix Cobrança contract. No bank account, key, dynamic QR,
// payment or entitlement exists until an authenticated PSP is connected.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Only structural validation. Cannot verify a Pix key is registered. */
export function validCnpjPixKey(raw) {
  // Brazilian CNPJ/Pix keys support the new 12-position alphanumeric prefix
  // and two numeric check digits. For A-Z, use ASCII decimal minus 48.
  if(typeof raw!=="string"||! /^[A-Z0-9]{12}[0-9]{2}$/.test(raw)||
     /^(\d)\1{13}$/.test(raw))return false;
  const digits=[...raw.slice(0,12)].map(ch=>ch.charCodeAt(0)-48);
  const check=(slice,weights)=>{
    const sum=slice.reduce((s,n,i)=>s+n*weights[i],0);
    const rem=sum%11;
    return rem<2?0:11-rem;
  };
  return Number(raw[12])===check(digits,[5,4,3,2,9,8,7,6,5,4,3,2])&&
    Number(raw[13])===check([...digits,Number(raw[12])],[6,5,4,3,2,9,8,7,6,5,4,3,2]);
}

/** Stable txid from the single durable UUID order; never regenerate on click. */
export function pixTxidForOrder(orderId) {
  if(typeof orderId!=="string"||!uuid.test(orderId))
    throw new Error("PIX_ORDER_REFERENCE_INVALID");
  return orderId.replaceAll("-","").toUpperCase();
}

/** Request fields for a PSP sandbox's *dynamic* Pix Cobrança API.
 * The server must verify CNPJ key ownership with the PSP before enabling. */
export function pixCnpjChargeRequest(order,receiver) {
  if(!order||order.provider!=="pix_cnpj"||order.environment!=="test"||
     order.checkoutAttemptClaimed!==true||!uuid.test(order.ownerId??""))
    throw new Error("PIX_CHARGE_NOT_AUTHORIZED_OR_RESERVED");
  const quote=windowsPrepaidQuote(order.planCode,"pix_cnpj");
  if(order.currency!=="BRL"||order.amountMinor!==quote.amountMinor||
     order.periodDays!==30)
    throw new Error("PIX_CHARGE_CATALOG_MISMATCH");
  if(!validCnpjPixKey(receiver?.cnpjKey)||receiver.registeredWithPsp!==true||
     typeof receiver.pspAccountRef!=="string"||
     !/^[A-Za-z0-9_-]{8,128}$/.test(receiver.pspAccountRef))
    throw new Error("PIX_RECEIVER_NOT_CONFIGURED");
  const txid=pixTxidForOrder(order.orderId);
  return Object.freeze({
    txid,provider:"pix_cnpj",environment:"test",
    receiverAccountRef:receiver.pspAccountRef,
    request:{
      calendario:{expiracao:3600},
      valor:{original:(quote.amountMinor/100).toFixed(2)},
      chave:receiver.cnpjKey,
      solicitacaoPagador:"Licenca GAIA Windows 30 dias"
    },
    // Dynamic QR must come from a valid PSP response, not a static QR.
    qrCodeAvailable:false,licenseActivated:false
  });
}

/** Requires a fresh independently authenticated PSP transaction lookup.
 * Client screenshot, proof-of-payment image or bare webhook cannot grant
 * entitlement. Caller must unique-index settlement E2E/txid in the ledger. */
export function assessPixCnpjReceipt(order,settlement,receiver) {
  const fail=reason=>Object.freeze({consistent:false,reason});
  if(!order||order.provider!=="pix_cnpj"||order.environment!=="test")
    return fail("PIX_ORDER_INVALID");
  let txid,quote;
  try{txid=pixTxidForOrder(order.orderId);
      quote=windowsPrepaidQuote(order.planCode,"pix_cnpj");}
  catch{return fail("PIX_ORDER_INVALID");}
  if(order.providerReference!==txid||order.periodDays!==30||
     order.amountMinor!==quote.amountMinor||order.currency!=="BRL")
    return fail("PIX_ORDER_BINDING_INVALID");
  if(!validCnpjPixKey(receiver?.cnpjKey)||receiver.registeredWithPsp!==true||
     typeof receiver.pspAccountRef!=="string"||!receiver.pspAccountRef)
    return fail("PIX_RECEIVER_NOT_CONFIGURED");
  if(settlement?.source!=="authenticated_psp_query"||
     settlement.environment!=="test"||settlement.txid!==txid||
     settlement.beneficiaryCnpjKey!==receiver.cnpjKey||
     settlement.beneficiaryAccountRef!==receiver.pspAccountRef||
     settlement.orderId!==order.orderId||
     settlement.ownerId!==order.ownerId||
     typeof settlement.endToEndId!=="string"||
     !/^E[A-Za-z0-9]{15,40}$/.test(settlement.endToEndId))
    return fail("PIX_SETTLEMENT_BINDING_INVALID");
  if(settlement.status!=="settled")return fail("PIX_NOT_SETTLED");
  return assessProviderSettlement(order,{
    provider:"pix_cnpj",environment:"test",orderId:order.orderId,
    ownerId:order.ownerId,planCode:order.planCode,providerReference:txid,
    amountMinor:settlement.amountMinor,currency:settlement.currency,
    refundedMinor:settlement.refundedMinor,disputed:false,
    status:"settled",providerPaymentId:settlement.endToEndId,
    settledAt:settlement.settledAt
  });
}
