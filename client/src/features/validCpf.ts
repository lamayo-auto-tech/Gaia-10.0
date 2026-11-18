// Deterministic CPF check digits. A format/anti-typo check, not evidence
// of legal ownership, payer identity, or payment authorization.
export function validCpf(value:unknown):value is string {
  if(typeof value!=="string"||!/^[0-9]{11}$/.test(value)||
     /^([0-9])\1{10}$/.test(value))return false;
  const digits=[...value].map(Number);
  for(const length of [9,10]){
    const sum=digits.slice(0,length)
      .reduce((total,digit,index)=>total+digit*(length+1-index),0);
    const digit=(sum*10)%11;
    if(digits[length]!== (digit===10?0:digit))return false;
  }
  return true;
}
