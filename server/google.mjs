// "Sign in with Google": OpenID Connect authorization-code flow with PKCE and verified ID-token signatures.
import { Buffer } from 'node:buffer';
import { createHash, createPublicKey, randomBytes, verify as verifySignature } from 'node:crypto';

export const randomToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s) => createHash('sha256').update(s).digest('base64url');

/** Where to send the browser. state, nonce and verifier are fresh random tokens the caller keeps. */
export function authorizationUrl(google, { redirectUri, state, nonce, verifier, lang }) {
  const u = new URL(google.authUrl);
  u.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: sha256(verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
    hl: lang,
  }).toString();
  return u.toString();
}

const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const keySets = new Map();

async function signingKey(certsUrl, kid) {
  if (!certsUrl) throw new Error('Google: signing-key URL is not configured');
  const load = async (force = false) => {
    const cached = keySets.get(certsUrl);
    if (!force && cached && cached.expiresAt > Date.now()) return cached.keys;
    const response = await fetch(certsUrl, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Google: signing-key request failed (HTTP ' + response.status + ')');
    const data = await response.json();
    if (!Array.isArray(data.keys)) throw new Error('Google: signing-key response is invalid');
    const maxAge = Number(/(?:^|,)\s*max-age=(\d+)/i.exec(response.headers.get('cache-control') || '')?.[1] || 3600);
    keySets.set(certsUrl, { keys: data.keys, expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 86400) * 1000 });
    return data.keys;
  };
  let keys = await load();
  let jwk = keys.find((key) => key.kid === kid && key.kty === 'RSA' && (!key.use || key.use === 'sig') && (!key.alg || key.alg === 'RS256'));
  if (!jwk) {
    keys = await load(true);
    jwk = keys.find((key) => key.kid === kid && key.kty === 'RSA' && (!key.use || key.use === 'sig') && (!key.alg || key.alg === 'RS256'));
  }
  if (!jwk) throw new Error('Google: unknown ID-token signing key');
  return createPublicKey({ key: jwk, format: 'jwk' });
}

/** Verify the JWT signature and the OIDC claims for this client and this sign-in. */
export async function readIdToken(idToken, { clientId, nonce, certsUrl, now = Date.now() / 1000 }) {
  const parts = String(idToken).split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) throw new Error('Google: malformed ID token');
  let header;
  let claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error('Google: unreadable ID token');
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) throw new Error('Google: unsupported ID-token signature');
  const key = await signingKey(certsUrl, header.kid);
  const signature = Buffer.from(parts[2], 'base64url');
  if (!verifySignature('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, signature)) throw new Error('Google: invalid ID-token signature');
  if (!ISSUERS.has(claims.iss)) throw new Error('Google: wrong issuer');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(clientId)) throw new Error('Google: the token is for another client');
  if ((audiences.length > 1 || claims.azp !== undefined) && claims.azp !== clientId) throw new Error('Google: wrong authorized party');
  if (!(Number(claims.exp) > now)) throw new Error('Google: expired token');
  if (!(Number(claims.iat) > now - 86400 && Number(claims.iat) <= now + 60)) throw new Error('Google: invalid issue time');
  if (claims.nbf !== undefined && Number(claims.nbf) > now + 60) throw new Error('Google: token is not active yet');
  if (claims.nonce !== nonce) throw new Error('Google: wrong nonce');
  if (!claims.sub || String(claims.sub).length > 255) throw new Error('Google: no account id');
  if (!claims.email || !(claims.email_verified === true || claims.email_verified === 'true')) throw new Error('Google: the e-mail address is not verified');
  return { sub: String(claims.sub), email: String(claims.email).slice(0, 320), name: String(claims.given_name || claims.name || '').trim().slice(0, 64) };
}

/** Exchanges Google's one-time authorization code for a cryptographically verified identity. */
export async function exchangeCode(google, { code, redirectUri, verifier, nonce }) {
  const res = await fetch(google.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier, client_id: google.clientId, client_secret: google.clientSecret,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id_token) throw new Error('Google: token request refused (HTTP ' + res.status + ', ' + String(data.error || 'no id_token').slice(0, 60) + ')');
  return readIdToken(data.id_token, { clientId: google.clientId, nonce, certsUrl: google.certsUrl });
}
