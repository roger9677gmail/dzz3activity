import { NextResponse } from 'next/server';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import db from '@/lib/db';
import { buildSessionPayload, createSessionResponse } from '@/lib/auth';
import {
  clearLoginFailures,
  clientIp,
  recordLoginAttempt,
} from '@/lib/rate-limit';
import {
  consumeChallenge,
  credentialPublicKeyToText,
  normalizeEmail,
  webAuthnContext,
} from '@/lib/passkeys';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { email, challengeId, registration } = await request.json();
    const normalizedEmail = normalizeEmail(email);
    const expectedChallenge = await consumeChallenge({
      id: challengeId,
      email: normalizedEmail,
      purpose: 'enable',
    });
    if (!expectedChallenge || !registration) {
      return NextResponse.json({ error: '臉部辨識設定已逾時，請重新操作' }, { status: 400 });
    }

    const member = await db
      .prepare(
        `SELECT id, name, email, is_admin, admin_permissions, is_disabled
           FROM members
          WHERE email = ?`
      )
      .get(normalizedEmail);
    if (!member || member.is_disabled) {
      return NextResponse.json({ error: '無法開啟臉部辨識' }, { status: 401 });
    }

    const { origin, rpID } = webAuthnContext(request);
    const verification = await verifyRegistrationResponse({
      response: registration,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json({ error: '臉部辨識驗證失敗' }, { status: 400 });
    }

    const credential = verification.registrationInfo.credential;
    await db
      .prepare(
        `INSERT INTO member_passkeys
           (member_id, credential_id, public_key, counter, transports, device_type, backed_up)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        member.id,
        credential.id,
        credentialPublicKeyToText(credential.publicKey),
        credential.counter || 0,
        JSON.stringify(credential.transports || registration.response?.transports || []),
        verification.registrationInfo.credentialDeviceType,
        verification.registrationInfo.credentialBackedUp ? 1 : 0
      );

    const ip = clientIp(request);
    const emailKey = `email:${normalizedEmail}`;
    const ipKey = `ip:${ip}`;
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
    return NextResponse.json({ error: '臉部辨識設定失敗，請重新操作' }, { status: 400 });
  }
}
