/**
 * GAIA commercial account registration / login / password recovery.
 * These are Supabase Auth accounts, separate from the pre-existing GAIA LOCAL login.
 * All operations require an explicit deployment flag. The API is bound to loopback
 * until the managed HTTPS gateway, origins and session policies are in place.
 * No automatic billing membership is granted by sign-up.
 */
export function createCommerceAccountService({supabaseUrl,publishableKey,fetchImpl=fetch}) {
  const origin=new URL(supabaseUrl);
  if(origin.protocol!=="https:" || origin.username || origin.password || origin.pathname!=="/" ||
     typeof publishableKey!=="string" || publishableKey.length<10)
    throw new Error("COMMERCE_ACCOUNT_CONFIG_INVALID");
  async function call(path,body) {
    let response;
    try {
      response=await fetchImpl(origin.origin+"/auth/v1/"+path,{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{"Content-Type":"application/json",Accept:"application/json",apikey:publishableKey},
        body:JSON.stringify(body)
      });
    } catch {
      throw new Error("COMMERCE_AUTH_PROVIDER_UNAVAILABLE");
    }
    const raw=await response.text();
    if(raw.length>16384)throw new Error("COMMERCE_AUTH_PROVIDER_UNAVAILABLE");
    let payload;try{payload=JSON.parse(raw);}catch{throw new Error("COMMERCE_AUTH_PROVIDER_UNAVAILABLE");}
    return {ok:response.ok,payload};
  }
  const validEmail=email=>typeof email==="string" && email.length<=254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  return Object.freeze({
    async signUp({email,password}) {
      if(!validEmail(email) || typeof password!=="string" || password.length<12 || password.length>128)
        throw new Error("COMMERCE_AUTH_INVALID_INPUT");
      // Do not return access/refresh tokens if Supabase's email-confirmation
      // setting was disabled unintentionally: this prevents accidental bypass.
      const response=await call("signup",{email,password});
      if(!response.ok)throw new Error("COMMERCE_AUTH_REQUEST_REJECTED");
      return {confirmationRequired:true,message:"Confira seu e-mail para confirmar o cadastro."};
    },
    async signIn({email,password}) {
      if(!validEmail(email) || typeof password!=="string" || password.length>128)
        throw new Error("COMMERCE_AUTH_INVALID_INPUT");
      const response=await call("token?grant_type=password",{email,password});
      if(!response.ok)throw new Error("COMMERCE_AUTH_REJECTED");
      const p=response.payload;
      if(typeof p.access_token!=="string" || p.access_token.length<40 ||
         typeof p.expires_in!=="number" || !Number.isSafeInteger(p.expires_in) ||
         p.expires_in<1 || p.expires_in>86400)
        throw new Error("COMMERCE_AUTH_PROVIDER_INVALID");
      // Tokens remain in application memory only; refresh tokens are never
      // written to disk, sent to a third party or returned by this endpoint.
      return {accessToken:p.access_token,expiresAt:new Date(Date.now()+p.expires_in*1000).toISOString()};
    },
    async recover({email}) {
      if(!validEmail(email))throw new Error("COMMERCE_AUTH_INVALID_INPUT");
      // Supabase dashboard must have a safe, allow-listed redirect and SMTP.
      await call("recover",{email});
      // Do not disclose whether an account exists.
      return {message:"Se o e-mail estiver cadastrado, você receberá as instruções de recuperação."};
    }
  });
}
