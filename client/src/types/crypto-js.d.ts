// crypto-js não publica tipos próprios e o projeto não declara @types/crypto-js.
// A declaração abaixo libera o type-check sem alterar o comportamento em runtime.
declare module "crypto-js";
