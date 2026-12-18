export interface ActivationRequest {
    token: string;
}
export interface ActivationResponse {
    success: boolean;
    message: string;
}
export declare function parseActivationRequest(body: unknown): ActivationRequest | null;
export declare function activationResponse(confirmed: boolean): ActivationResponse;
//# sourceMappingURL=activation-contract.d.ts.map