
import {
    issueAuthAction,
    consumeAuthAction
} from "file:///opt/gaia-nemisis-auth/dist/auth-action-store.js";

import {
    validPassword
} from "file:///opt/gaia-nemisis-auth/dist/password-security.js";

export function createRecovery(pool, purpose) {

    if (
        typeof purpose !== "string" ||
        !purpose.toLowerCase().includes("reset")
    ) {
        throw new Error("Invalid recovery purpose");
    }

    async function issueForEmail(email, deliver) {

        if (
            typeof email !== "string" ||
            email.length > 254 ||
            typeof deliver !== "function"
        ) return;

        email=email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            return;

        const result=await pool.query(
            `SELECT id,email
             FROM public.users
             WHERE lower(email)=$1
             AND email_verified_at IS NOT NULL
             LIMIT 2`,
            [email]
        );

        if (result.rows.length!==1)
            return;

        const user=result.rows[0];

        const action=await issueAuthAction(
            pool,user.id,purpose
        );

        const token=typeof action==="string"
            ? action
            : action?.token ?? action?.rawToken;

        if (
            typeof token!=="string" ||
            token.length<20 ||
            token.length>512
        ) {
            throw new Error("Unexpected token contract");
        }

        await deliver({
            email:user.email,
            token
        });
    }

    async function reset(token,newPassword) {

        if (
            typeof token!=="string" ||
            token.length<20 ||
            token.length>512 ||
            typeof newPassword!=="string" ||
            !validPassword(newPassword)
        ) {
            throw new Error("Invalid recovery input");
        }

        return await consumeAuthAction(
            pool,purpose,token,newPassword
        );
    }

    return Object.freeze({
        issueForEmail,
        reset
    });
}
