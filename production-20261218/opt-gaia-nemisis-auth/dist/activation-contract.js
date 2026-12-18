export function parseActivationRequest(body) {
    if (typeof body !== 'object' ||
        body === null) {
        return null;
    }
    const { token } = body;
    if (typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(token)) {
        return null;
    }
    return { token };
}
export function activationResponse(confirmed) {
    return {
        success: confirmed,
        message: confirmed
            ? 'E-mail confirmado com sucesso.'
            : 'Link invalido, expirado ou utilizado.'
    };
}
//# sourceMappingURL=activation-contract.js.map