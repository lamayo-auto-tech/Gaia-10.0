import type { Pool } from 'pg';

import {
    issueAuthAction,
    consumeAuthAction
} from './auth-action-store.js';

export interface ActivationMessage {
    email: string;
    token: string;
    expiresAt: Date;
    purpose: 'email_verification';
}

export type ActivationDelivery = (
    message: ActivationMessage
) => Promise<void>;

export function createEmailVerification(
    pool: Pool,
    deliver: ActivationDelivery
) {

    async function requestActivation(
        userId: string
    ): Promise<boolean> {

        if (
            typeof userId !== 'string' ||
            !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(userId)
        ) {
            return false;
        }

        const action = await issueAuthAction(
            pool,
            userId,
            'email_verification'
        );

        if (!action) {
            return false;
        }

        await deliver({
            email: action.email,
            token: action.token,
            expiresAt: action.expiresAt,
            purpose: 'email_verification'
        });

        return true;
    }

    async function confirmActivation(
        token: unknown
    ): Promise<boolean> {

        if (
            typeof token !== 'string' ||
            !/^[a-f0-9]{64}$/.test(token)
        ) {
            return false;
        }

        return consumeAuthAction(
            pool,
            'email_verification',
            token
        );
    }

    return Object.freeze({
        requestActivation,
        confirmActivation
    });
}
