import fs from 'node:fs';import crypto from 'node:crypto';import {hashPassword} from './password-security.js';export function mountGoogleRoutes({app,pool,jwt,jwtSecret}){
app.post('/auth/google',async(req,res)=>{try{
const credential=String(req.body?.credential||'');
if(!credential||credential.length>5000)return res.status(400).json({success:false,message:'Credencial Google ausente'});
const parts=credential.split('.');if(parts.length!==3)return res.status(401).json({success:false,message:'Credencial Google inválida'});
const hdr=JSON.parse(Buffer.from(parts[0],'base64url').toString());const p=JSON.parse(Buffer.from(parts[1],'base64url').toString());const jwks=JSON.parse(fs.readFileSync('/opt/gaia-nemisis-auth/google-certs.json','utf8'));const jwk=jwks.keys.find(k=>k.kid===hdr.kid);
if(!jwk||hdr.alg!=='RS256'||!crypto.verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),crypto.createPublicKey({key:jwk,format:'jwk'}),Buffer.from(parts[2],'base64url')))return res.status(401).json({success:false,message:'Assinatura Google inválida'});
const aud='486841067456-8pam2ad6ipi506sn231885qukha4vich.apps.googleusercontent.com';
if(p.aud!==aud||!['accounts.google.com','https://accounts.google.com'].includes(p.iss)||String(p.email_verified)!=='true'||!p.email||Number(p.exp)*1000<Date.now())return res.status(401).json({success:false,message:'Credencial Google recusada'});
const email=String(p.email).trim().toLowerCase();
let q=await pool.query('SELECT id,email,session_version,email_verified_at FROM public.users WHERE lower(email)=$1 LIMIT 1',[email]);
let user=q.rows[0];
if(!user){const id=crypto.randomUUID();const nome=String(p.name||email.split('@')[0]).slice(0,120);const senha=await hashPassword(crypto.randomBytes(32).toString('hex'));
const ins=await pool.query('INSERT INTO public.users(id,nome,email,senha_hash,aceite_termos_em,termos_versao,privacidade_versao,consentimento_lgpd_em,email_verified_at) VALUES($1,$2,$3,$4,clock_timestamp(),$5,$6,clock_timestamp(),clock_timestamp()) RETURNING id,email,session_version',[id,nome,email,senha,'google-2026-12-15','google-2026-12-15']);user=ins.rows[0];}
else if(!user.email_verified_at){await pool.query('UPDATE public.users SET email_verified_at=clock_timestamp() WHERE id=$1',[user.id]);}
const token=jwt.sign({id:user.id,email:user.email,isGuest:false,sessionVersion:String(user.session_version)},jwtSecret,{expiresIn:'7d'});
return res.json({success:true,message:'Login Google realizado com sucesso',data:{token,userId:user.id,email:user.email}});
}catch(e){console.error('Erro login Google',e?.message);return res.status(500).json({success:false,message:'Erro no servidor'});}});};
