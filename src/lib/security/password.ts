import crypto from "crypto";

/**
 * Secure PBKDF2 Password and PIN code hashing module for Kuettu Global POS.
 * Uses 100,000 iterations of SHA-512 with a cryptographically secure 16-byte random salt.
 */

const ITERATIONS = 100000;
const KEY_LEN = 64; // 512 bits
const DIGEST = "sha512";

/**
 * Hashes a plaintext PIN code or password.
 * Output format: pbkdf2:100000:<salt_hex>:<hash_hex>
 */
export function hashPinCode(pin: string): string {
  const cleanPin = String(pin || "").trim();
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.pbkdf2Sync(cleanPin, salt, ITERATIONS, KEY_LEN, DIGEST);
  return `pbkdf2:${ITERATIONS}:${salt}:${derivedKey.toString("hex")}`;
}

/**
 * Checks whether a stored PIN/password is already hashed with PBKDF2.
 */
export function isHashedPin(storedHashOrPlain: string | null | undefined): boolean {
  return Boolean(storedHashOrPlain && String(storedHashOrPlain).trim().startsWith("pbkdf2:"));
}

/**
 * Verifies a PIN code against a stored hash (or plain text fallback for backward-compatibility).
 */
export function verifyPinCode(pin: string, storedHashOrPlain: string | null | undefined): boolean {
  if (!storedHashOrPlain || !pin) return false;

  const cleanPin = String(pin).trim();
  const cleanStored = String(storedHashOrPlain).trim();

  // If already in PBKDF2 hashed format
  if (cleanStored.startsWith("pbkdf2:")) {
    const parts = cleanStored.split(":");
    if (parts.length !== 4) return false;

    const iterations = parseInt(parts[1], 10);
    if (isNaN(iterations) || iterations < 10000 || iterations > 500000) return false;

    const salt = parts[2];
    const expectedHash = parts[3];
    if (!salt || !expectedHash || expectedHash.length !== KEY_LEN * 2 || !/^[0-9a-f]+$/i.test(expectedHash)) {
      return false;
    }

    const actualKey = crypto.pbkdf2Sync(cleanPin, salt, iterations, KEY_LEN, DIGEST);
    const actualHash = actualKey.toString("hex");

    const actualBuf = Buffer.from(actualHash, "hex");
    const expectedBuf = Buffer.from(expectedHash, "hex");
    if (actualBuf.length !== expectedBuf.length) return false;

    // Timing-safe comparison to prevent side-channel timing attacks
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  }

  // Backward compatibility fallback for pre-existing plain text PINs (timing-safe)
  const inputBuf = Buffer.from(cleanPin, "utf8");
  const storedBuf = Buffer.from(cleanStored, "utf8");
  if (inputBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(inputBuf, storedBuf);
}
