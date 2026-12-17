// Client-side AES-256-GCM Zero-Knowledge text encryption using Web Crypto API.
// Passphrase stays ONLY in the family member's browser (never sent to Supabase).

export const ENC_PREFIX = "enc:v1:";

export function isEncryptedText(value: string | null | undefined): boolean {
  return Boolean(value && value.startsWith(ENC_PREFIX));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

const keyCache = new Map<string, CryptoKey>();

async function deriveAesKey(
  passphrase: string,
  householdId: string
): Promise<CryptoKey> {
  const cacheKey = `${householdId}:${passphrase}`;
  const cached = keyCache.get(cacheKey);
  if (cached) return cached;

  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(`neruta-e2ee-v1:${householdId}`),
      iterations: 100_000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  keyCache.set(cacheKey, aesKey);
  return aesKey;
}

export async function encryptText(
  plain: string,
  passphrase: string,
  householdId: string
): Promise<string> {
  if (!plain || !passphrase) return plain;
  if (isEncryptedText(plain)) return plain;
  if (typeof crypto === "undefined" || !crypto.subtle) return plain;

  const key = await deriveAesKey(passphrase, householdId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plain);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );
  const cipherBytes = new Uint8Array(cipherBuf);
  return `${ENC_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(cipherBytes)}`;
}

export async function decryptText(
  value: string,
  passphrase: string,
  householdId: string
): Promise<string> {
  if (!value || !isEncryptedText(value)) return value;
  if (!passphrase || typeof crypto === "undefined" || !crypto.subtle) {
    return "[Terkunci - masukkan Kunci Privasi di Pengaturan]";
  }

  try {
    const rest = value.slice(ENC_PREFIX.length);
    const [ivB64, cipherB64] = rest.split(":");
    if (!ivB64 || !cipherB64) return value;

    const key = await deriveAesKey(passphrase, householdId);
    const iv = base64ToBytes(ivB64);
    const cipherBytes = base64ToBytes(cipherB64);
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return "[Terkunci - Kunci Privasi tidak cocok]";
  }
}

export async function encryptAmountValue(
  amount: number,
  passphrase: string,
  householdId: string
): Promise<{ amount: number; amount_enc: string | null }> {
  const cleanAmount = Math.round(Number(amount || 0));
  if (!passphrase || typeof crypto === "undefined" || !crypto.subtle) {
    return { amount: cleanAmount, amount_enc: null };
  }
  const encrypted = await encryptText(
    String(cleanAmount),
    passphrase,
    householdId
  );
  if (isEncryptedText(encrypted)) {
    return { amount: 0, amount_enc: encrypted };
  }
  return { amount: cleanAmount, amount_enc: null };
}

export async function decryptAmountValue(
  amount: number,
  amountEnc: string | null | undefined,
  passphrase: string,
  householdId: string
): Promise<number> {
  if (!amountEnc || !isEncryptedText(amountEnc)) {
    return Number(amount || 0);
  }
  if (!passphrase || typeof crypto === "undefined" || !crypto.subtle) {
    return 0;
  }
  const plain = await decryptText(amountEnc, passphrase, householdId);
  const parsed = Number(plain);
  return Number.isFinite(parsed) ? parsed : 0;
}
