/**
 * Secret settings and two-step login secrets are encrypted with the Phase 7
 * key ring (src/server/security/crypto/keys.ts). Values saved by Phase 6
 * ("enc:v1:...") are still read with key k1.
 */
export { decrypt, encrypt, isEncrypted } from "../security/crypto/keys";
