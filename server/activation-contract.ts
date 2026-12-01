export interface ActivationRequest {
    token: string;
}

export interface ActivationResponse {
    success: boolean;
    message: string;
}

export function parseActivationRequest(
    body: unknown
): ActivationRequest | null {
    if (
        typeof body !== 'object' ||
        body === null
    ) {
        return null;
    }

    const { token } = body as Record<string, unknown>;

    if (
        typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(token)
    ) {
        return null;
    }

    return { token };
}

export function activationResponse(
    confirmed: boolean
): ActivationResponse {
    return {
        success: confirmed,
        message: confirmed
            ? 'E-mail confirmado com sucesso.'
            : 'Link invalido, expirado ou utilizado.'
    };
}
