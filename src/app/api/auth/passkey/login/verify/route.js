import { NextResponse } from 'next/server';
import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import db from '@/lib/db';
import { buildSessionPayload, createSessionResponse } from '@/lib/auth';
import {
  clientIp,
  checkLoginThrottle,
  clearLoginFailures,
  recordLoginAttempt,
} from '@/lib/rate-limit';
import {
  consumeChallenge,
  credentialPublicKeyFromText,
  normalizeEmail,
  parseTransports,
  webAuthnContext,
} from '@/lib/passkeys';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { email, challengeId, authentication } = await request.json();
    const normalizedEmail = normalizeEmail(email);
    const ip = clientIp(request);
    const emailKey = `email:${normalizedEmail}`;
    const ipKey = `ip:${ip}`;

    const throttle = await checkLoginThrottle([emailKey, ipKey]);
    if (throttle.blocked) {
      return NextResponse.json(
        { error: '嘗試次數過多，請稍後再試' },
        { status: 429, headers: { 'Retry-After': String(throttle.retryAfterSec) } }
      );
    }

    const member = await db
      .prepare(
        `SELECT id, name, email, is_admin, admin_permissions, is_disabled
           FROM members
          WHERE email = ?`
      )
      .get(normalizedEmail);

    const passkey = authentication?.id
      ? await db
          .prepare(
            `SELECT id, credential_id, public_key, counter, transports
               FROM member_passkeys
              WHERE credential_id = ?`
          )
          .get(authentication.id)
      : null;

    const expectedChallenge = await consumeChallenge({
      id: challengeId,
      email: normalizedEmail,
      purpose: 'authentication',
    });

    if (!member || member.is_disabled || !passkey || !expectedChallenge) {
      await recordLoginAttempt(emailKey, false);
      await recordLoginAttempt(ipKey, false);
      return NextResponse.json({ error: '臉部辨識登入失敗' }, { status: 401 });
    }

    const { origin, rpID } = webAuthnContext(request);
    const verification = await verifyAuthenticationResponse({
      response: authentication,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: passkey.credential_id,
        publicKey: credentialPublicKeyFromText(passkey.public_key),
        counter: Number(passkey.counter || 0),
        transports: parseTransports(passkey.transports),
      },
      requireUserVerification: true,
    });

    if (!verification.verified) {
      await recordLoginAttempt(emailKey, false);
      await recordLoginAttempt(ipKey, false);
      return NextResponse.json({ error: '臉部辨識登入失敗' }, { status: 401 });
    }

    await db
      .prepare('UPDATE member_passkeys SET counter = ?, last_used_at = NOW() WHERE id = ?')
      .run(verification.authenticationInfo.newCounter, passkey.id);
    await recordLoginAttempt(emailKey, true);
    await clearLoginFailures([emailKey, ipKey]);

    const payload = buildSessionPayload(member);
    return createSessionResponse(payload, {
      success: true,
      name: member.name,
      is_admin: payload.is_admin,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: '臉部辨識登入失敗' }, { status: 401 });
  }
}
