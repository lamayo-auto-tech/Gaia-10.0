import crypto from "node:crypto";

import {
    createRecovery
} from "./recovery.mjs";

import {
    spawn
} from "node:child_process";

import {
    statSync
} from "node:fs";

const MAILER="/usr/local/libexec/gaia-recovery-mailer";

export function mountRecoveryRoutes(app,pool) {

    const limits=new Map();

    const WINDOW=10*60*1000;

    let total=0;

    let start=Date.now();

    function allowed(key,max) {

        const now=Date.now();

        if (now-start>=WINDOW) {

            start=now;
            total=0;

            limits.clear();

        }

        if (total>=30)
            return false;

        total++;

        const hash=crypto.createHash("sha256")
            .update(key)
            .digest("hex");

        const value=limits.get(hash)||0;

        if (value>=max)
            return false;

        limits.set(hash,value+1);

        return true;

    }

    function guard(req,res) {

        res.set(
            "Cache-Control",
            "no-store"
        );

        if (
            ![
                "127.0.0.1",
                "::1",
                "::ffff:127.0.0.1"
            ].includes(
                req.socket.remoteAddress
            )
        ) {

            res.status(403).json({
                success:false
            });

            return false;
        }

        if (
            req.headers.host!=="127.0.0.1:3101"
        ) {

            res.status(403).json({
                success:false
            });

            return false;
        }

        if (
            req.headers.origin &&
            req.headers.origin!=="http://127.0.0.1:3101"
        ) {

            res.status(403).json({
                success:false
            });

            return false;
        }

        if (!req.is("application/json")) {

            res.status(415).json({
                success:false
            });

            return false;
        }

        return true;
    }

    function mailAvailable() {

        try {

            const info=statSync(MAILER);

            return (
                info.isFile()
                && info.uid===0
                && (info.mode & 0o022)===0
                && (info.mode & 0o111)!==0
            );

        } catch {

            return false;

        }
    }

    async function deliver(payload) {

        if (!mailAvailable())

            throw new Error("Mail unavailable");

        await new Promise((resolve,reject)=>{

            const child=spawn(
                MAILER,
                [],
                {
                    stdio:[
                        "pipe","ignore","ignore"
                    ],
                    env:{
                        PATH:"/usr/local/bin:/usr/bin:/bin",
                        LANG:"C.UTF-8"
                    }
                }
            );

            const timer=setTimeout(()=>{

                child.kill("SIGKILL");

                reject(new Error(
                    "Mail timeout"
                ));

            },15000);

            child.once("error",()=>{

                clearTimeout(timer);

                reject(new Error(
                    "Mail error"
                ));

            });

            child.once("exit",code=>{

                clearTimeout(timer);

                if (code===0)

                    resolve();

                else

                    reject(new Error(
                        "Mail failed"
                    ));

            });

            child.stdin.on("error",()=>{});

            child.stdin.end(
                JSON.stringify(payload)
            );

        });

    }

    async function recovery() {

        const result=await pool.query(`
            SELECT pg_get_constraintdef(oid)
                AS definition
            FROM pg_constraint
            WHERE conrelid=
                'public.auth_action_tokens'::regclass
            AND conname=
                'auth_action_tokens_purpose_check'
        `);

        if (result.rows.length!==1)

            throw new Error(
                "Recovery contract unavailable"
            );

        const purposes=[
            ...result.rows[0].definition
                .matchAll(/'([^']+)'/g)
        ].map(x=>x[1]).filter(
            x=>x.toLowerCase().includes("reset")
        );

        if (purposes.length!==1)

            throw new Error(
                "Recovery purpose unavailable"
            );

        return createRecovery(
            pool,purposes[0]
        );

    }

    app.post(
        "/auth/forgot-password",
        async (req,res)=>{

            if (!guard(req,res))
                return;

            if (!mailAvailable())

                return res.status(503).json({
                    success:false,
                    message:"Recuperação temporariamente indisponível."
                });

            const email=req.body?.email;

            if (
                typeof email!=="string"
                || email.length>254
                || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                    email.trim()
                )
            )

                return res.status(400).json({
                    success:false
                });

            if (!allowed(
                "request:"+email.trim().toLowerCase(),
                3
            ))

                return res.status(429).json({
                    success:false
                });

            try {

                const service=await recovery();

                await service.issueForEmail(
                    email,deliver
                );

            } catch {

                console.error(
                    "GAIA_RECOVERY_REQUEST_FAILED"
                );

            }

            return res.status(202).json({
                success:true,
                message:"Se a conta estiver apta, serão enviadas instruções de recuperação."
            });

        }
    );

    app.post(
        "/auth/reset-password",
        async (req,res)=>{

            if (!guard(req,res))
                return;

            const token=req.body?.token;

            const password=req.body?.senha;

            if (
                typeof token!=="string"
                || token.length<20
                || token.length>512
                || typeof password!=="string"
                || password.length>256
            )

                return res.status(400).json({
                    success:false
                });

            if (!allowed(
                "reset:"+token,5
            ))

                return res.status(429).json({
                    success:false
                });

            try {

                const service=await recovery();

                const success=await service.reset(
                    token,password
                );

                if (success!==true)

                    return res.status(400).json({
                        success:false
                    });

                return res.status(200).json({
                    success:true
                });

            } catch {

                return res.status(400).json({
                    success:false
                });

            }

        }
    );

}
