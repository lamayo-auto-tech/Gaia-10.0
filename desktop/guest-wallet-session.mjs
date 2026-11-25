import {readFile,writeFile,rename,unlink,stat} from "node:fs/promises";
import {join} from "node:path";

// Only the rotating refresh token survives a restart; it is encrypted via
// Electron safeStorage (Windows DPAPI). Never put tokens in localStorage,
// browser URL, diagnostics, or a plaintext application configuration file.
const tokenPattern=/^[A-Za-z0-9_.-]{24,4096}$/;
export function guestWalletSessionStore(root,{encrypt,decrypt}) {
  if(typeof root!=="string"||typeof encrypt!=="function"||
     typeof decrypt!=="function")
    throw new Error("GAIA_GUEST_SECURE_STORAGE_NOT_CONFIGURED");
  const file=join(root,"guest-wallet-session.dpapi");
  let writes=Promise.resolve();
  return Object.freeze({
    async read(){
      let info;
      try{info=await stat(file);}
      catch(e){
        if(e?.code==="ENOENT")return null;
        // eslint-disable-next-line preserve-caught-error -- do not expose private storage paths or raw filesystem errors.
        throw new Error("GAIA_GUEST_SESSION_READ_UNAVAILABLE");
      }
      if(!info.isFile()||info.size<16||info.size>16384)
        throw new Error("GAIA_GUEST_SESSION_CORRUPT");
      try{
        const value=decrypt(await readFile(file));
        if(typeof value!=="string"||!tokenPattern.test(value))
          throw new Error("INVALID_SESSION");
        return value;
      }catch{
        // Never silently create a new paying identity if the previous
        // installation has an unreadable paid session.
        throw new Error("GAIA_GUEST_SESSION_CORRUPT");
      }
    },
    async write(token){
      if(typeof token!=="string"||!tokenPattern.test(token))
        throw new Error("GAIA_GUEST_REFRESH_INVALID");
      // Encrypt before queued I/O, never persist plaintext.
      const ciphertext=encrypt(token);
      if(!Buffer.isBuffer(ciphertext)||ciphertext.length<16||
         ciphertext.length>16384)
        throw new Error("GAIA_GUEST_ENCRYPTION_UNAVAILABLE");
      writes=writes.catch(()=>{}).then(async()=>{
        await writeFile(file+".tmp",ciphertext,{mode:0o600});
        await rename(file+".tmp",file);
      });
      await writes;
      return true;
    },
    async clear(){
      writes=writes.catch(()=>{}).then(async()=>{
        await unlink(file).catch(e=>{if(e?.code!=="ENOENT")throw e;});
        await unlink(file+".tmp").catch(e=>{if(e?.code!=="ENOENT")throw e;});
      });
      await writes;
      return true;
    }
  });
}
