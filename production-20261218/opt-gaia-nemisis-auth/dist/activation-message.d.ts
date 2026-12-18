import type { ActivationMessage } from './email-verification.js';
export declare function createActivationMessage(action: ActivationMessage): Readonly<{
    to: string;
    subject: "GAIA NEMISIS | Confirme sua conta";
    text: string;
    purpose: "email_verification";
}>;
//# sourceMappingURL=activation-message.d.ts.map