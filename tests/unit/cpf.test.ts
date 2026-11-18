import test from "node:test";
import assert from "node:assert/strict";
import {validCpf} from "../../client/src/features/validCpf.js";

test("PicPay checkout accepts mathematically valid CPF values",()=>{
  for(const cpf of ["52998224725","11144477735","12345678909"])
    assert.equal(validCpf(cpf),true,cpf);
});
test("PicPay checkout refuses missing, malformed and typoed CPF",()=>{
  for(const cpf of ["00000000000","11111111111","52998224726",
    "11144477736","529.982.247-25","5299822472","",null,undefined])
    assert.equal(validCpf(cpf),false,String(cpf));
});
