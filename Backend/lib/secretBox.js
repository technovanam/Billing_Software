// Encrypts small secrets (a business's GSP API password) before they are
// stored in Firestore: AES-256-GCM with CREDENTIALS_ENCRYPTION_KEY, a 32-byte
// key given as 64 hex characters or base64. Without the key nothing is saved.
//   Generate one:  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
const crypto = require('crypto');

class SecretBoxNotConfiguredError extends Error {
  constructor() {
    super('CREDENTIALS_ENCRYPTION_KEY is not set on the server.');
  }
}

function loadKey(env = process.env) {
  const raw = String(env.CREDENTIALS_ENCRYPTION_KEY || '').trim();
  if (!raw) return null;
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('CREDENTIALS_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64).');
  return key;
}

function isConfigured(env = process.env) {
  try {
    return Boolean(loadKey(env));
  } catch (_) {
    return false;
  }
}

// -> "v1:<iv>:<tag>:<ciphertext>" (base64 parts)
function seal(plaintext, env = process.env) {
  const key = loadKey(env);
  if (!key) throw new SecretBoxNotConfiguredError();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

function open(sealed, env = process.env) {
  const key = loadKey(env);
  if (!key) throw new SecretBoxNotConfiguredError();
  const [version, iv, tag, data] = String(sealed || '').split(':');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Stored secret is unreadable.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}

module.exports = { seal, open, isConfigured, SecretBoxNotConfiguredError };
