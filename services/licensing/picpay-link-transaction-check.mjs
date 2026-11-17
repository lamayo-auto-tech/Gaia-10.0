// Read-only status classification. A Link can accept repeated payments by
// PicPay default; paid/not-refunded alone is not software entitlement.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statuses=new Set(["DENIED","PAYED","AUTHORIZED","PENDING","CANCELLED","PARTREFUNDED","REFUNDED"]);
export function classifyPicPayLinkTransactions(payload,{linkId,amountMinor}={}){
  if(!payload||typeof payload!=="object"||payload.originId!==linkId||
     !Number.isSafeInteger(amountMinor)||amountMinor<1||
     !Array.isArray(payload.transactions)||payload.transactions.length>100||
     payload.nextPage!==null||payload.currentPage!==1)
    throw new Error("PIC_PAY_LINK_TRANSACTIONS_UNVERIFIED");
  const tx=payload.transactions.map(row=>{
    const id=row?.transactionId??row?.id;
    if(typeof id!=="string"||!UUID.test(id)||
       !statuses.has(row.status)||
       !Number.isSafeInteger(row.amount)||row.amount<0)
      throw new Error("PIC_PAY_LINK_TRANSACTION_INVALID");
    return Object.freeze({id,status:row.status,amountMinor:row.amount});
  });
  const paid=tx.filter(x=>x.status==="PAYED");
  const reversal=tx.some(x=>x.status==="REFUNDED"||x.status==="PARTREFUNDED");
  const overpayment=paid.length>1;
  const amountMismatch=paid.some(x=>x.amountMinor!==amountMinor);
  return Object.freeze({
    transactions:Object.freeze(tx),
    decision:reversal||overpayment||amountMismatch
      ?"needs_review":paid.length===1?"paid_observed":"pending",
    paidObserved:paid.length===1&&!reversal&&!amountMismatch,
    possibleMultiplePayments:true,
    requiresImmediateInactivation:paid.length===1&&!reversal&&!amountMismatch,
    paymentSettled:false,
    licenseActivated:false
  });
}
