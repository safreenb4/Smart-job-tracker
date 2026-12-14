import crypto from 'node:crypto';
import type { Request } from 'express';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'jobtrack_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface PendingOAuthState {
  nonceHash: string;
  codeVerifier: string;
  linkUserId: number | null;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __jobtrackOAuthStates?: Map<string, PendingOAuthState>;
};

const pendingStates = (globalStore.__jobtrackOAuthStates ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isHttpsApp(): boolean {
  return getAppUrl().startsWith('https://');
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function buildPkceChallenge(codeVerifier: string): string {
  return crypto
    .createHash('sha256')
    .update(codeVerifier, 'ascii')
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function createOAuthState(linkUserId: number | null = null): {
  state: string;
  nonce: string;
  codeVerifier: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    linkUserId,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce, codeVerifier };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): PendingOAuthState | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }
  return entry;
}

export function isAllowedMutationOrigin(req: Request): boolean {
  const originHeader = req.headers.origin;
  const expectedOrigin = getExpectedOrigin();
  const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
  const hostValue = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;

  if (originHeader) {
    if (originHeader === expectedOrigin) return true;
    if (hostValue) {
      try {
        const parsed = new URL(originHeader);
        if (parsed.host === hostValue) return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  return req.headers['x-requested-with'] === 'JobTrack';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  try {
    const salt = Buffer.from(parts[1], 'hex');
    const expected = Buffer.from(parts[2], 'hex');
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. This window will close automatically.'
    : 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Google Sign-In</title></head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 24px; color: #0f172a;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebaseCerts && cachedFirebaseCerts.expiresAt > now) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(FIREBASE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Could not fetch Google public signing certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedFirebaseCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

export interface VerifiedFirebaseToken {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Google authentication token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  const certs = await getFirebasePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    cachedFirebaseCerts = null;
    const refreshed = await getFirebasePublicCerts();
    certPem = refreshed[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown Google signing key.');
  }

  const verifiedSig = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
    certPem,
    Buffer.from(signatureB64, 'base64url')
  );
  if (!verifiedSig) {
    throw new Error('Invalid Google authentication token signature.');
  }

  const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (claims.aud !== expectedProjectId || claims.iss !== expectedIssuer) {
    throw new Error('Token audience or issuer mismatch.');
  }
  if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 128) {
    throw new Error('Token subject is invalid.');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('Google authentication token has expired.');
  }
  if (typeof claims.iat !== 'number' || claims.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp is invalid.');
  }

  const email = (claims.email || '').trim().toLowerCase();
  if (!email || claims.email_verified !== true) {
    throw new Error('A verified Google email address is required.');
  }

  return {
    sub: claims.sub,
    email,
    emailVerified: true,
    name: (claims.name || '').trim(),
    picture: (claims.picture || '').trim(),
  };
}

