import { randomUUID } from 'crypto';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import db from './db';
import { APP_NAME } from './version';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function mysqlDate(value) {
  return value.toISOString().slice(0, 19).replace('T', ' ');
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function webAuthnContext(request) {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost || request.headers.get('host') || new URL(request.url).host;
  const proto = request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '') || 'https';
  const origin = request.headers.get('origin') || `${proto}://${host}`;
  return {
    rpName: APP_NAME,
    rpID: host.split(':')[0],
    origin,
  };
}

export async function saveChallenge({ email, purpose, challenge }) {
  const id = randomUUID();
  const expiresAt = mysqlDate(new Date(Date.now() + CHALLENGE_TTL_MS));
  await db.prepare('DELETE FROM webauthn_challenges WHERE expires_at < ?').run(mysqlDate(new Date()));
  await db
    .prepare(
      `INSERT INTO webauthn_challenges (id, email, purpose, challenge, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(id, normalizeEmail(email), purpose, challenge, expiresAt);
  return id;
}

export async function consumeChallenge({ id, email, purpose }) {
  if (!id) return null;
  const row = await db
    .prepare(
      `SELECT id, email, purpose, challenge, expires_at
         FROM webauthn_challenges
        WHERE id = ? AND purpose = ? AND email = ?`
    )
    .get(id, purpose, normalizeEmail(email));
  if (!row) return null;
  await db.prepare('DELETE FROM webauthn_challenges WHERE id = ?').run(id);
  if (new Date(String(row.expires_at).replace(' ', 'T')).getTime() < Date.now()) return null;
  return row.challenge;
}

export function credentialPublicKeyToText(publicKey) {
  return isoBase64URL.fromBuffer(publicKey);
}

export function credentialPublicKeyFromText(publicKey) {
  return isoBase64URL.toBuffer(publicKey);
}

export function parseTransports(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
