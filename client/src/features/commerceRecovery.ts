/** Password recovery for the GAIA commercial account only.
 * The configured Supabase recovery-email template must display {{ .Token }}
 * as a one-time code. The default magic-link-only template is insufficient.
 * No password, OTP, access token or refresh token is persisted.
 */
export async function completeCommercePasswordRecovery({
  authOrigin, publishableKey, email, otp, newPassword, fetchImpl=fetch
}: {
  authOrigin:string;publishableKey:string;email:string;otp:string;
  newPassword:string;fetchImpl?:typeof fetch
}): Promise<void> {
  const origin=new URL(authOrigin);
  if(origin.protocol!=="https:" || origin.username || origin.password ||
    origin.pathname!=="/" || !publishableKey || publishableKey.length<10)
    throw new Error("RECOVERY_NOT_CONFIGURED");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length>254 ||
     !/^\d{6,8}$/.test(otp) || newPassword.length<12 || newPassword.length>128)
    throw new Error("RECOVERY_INVALID_INPUT");
  const headers={"Content-Type":"application/json","Accept":"application/json","apikey":publishableKey};
  const verify=await fetchImpl(origin.origin+"/auth/v1/verify",{
    method:"POST",redirect:"error",cache:"no-store",
    headers,body:JSON.stringify({type:"recovery",email,token:otp}),
    signal:AbortSignal.timeout(10000)
  });
  if(!verify.ok)throw new Error("RECOVERY_CODE_REJECTED");
  const raw=await verify.text();
  if(raw.length>16384)throw new Error("RECOVERY_INVALID_RESPONSE");
  let data:unknown;
  try{data=JSON.parse(raw);}catch{throw new Error("RECOVERY_INVALID_RESPONSE");}
  const token=(data as {access_token?:unknown})?.access_token;
  if(typeof token!=="string" || token.length<40 || token.length>8192)
    throw new Error("RECOVERY_INVALID_RESPONSE");
  const updated=await fetchImpl(origin.origin+"/auth/v1/user",{
    method:"PUT",redirect:"error",cache:"no-store",
    headers:{...headers,Authorization:"Bearer "+token},
    body:JSON.stringify({password:newPassword}),
    signal:AbortSignal.timeout(10000)
  });
  if(!updated.ok)throw new Error("RECOVERY_UPDATE_FAILED");
}
