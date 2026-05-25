import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { generateRegistrationOptions } from '@simplewebauthn/server';
import db from '@/lib/db';
import {
  checkLoginThrottle,
  clientIp,
  recordLoginAttempt,
} from '@/lib/rate-limit';
import { normalizeEmail, parseTransports, saveChallenge, webAuthnContext } from '@/lib/passkeys';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { email, password } = await request.json();
    const normalizedEmail = normalizeEmail(email);
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail) || !password) {
      return NextResponse.json({ error: '請輸入 Email 與密碼後再開啟臉部辨識' }, { status: 400 });
    }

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
      .prepare('SELECT id, name, email, password, is_disabled FROM members WHERE email = ?')
      .get(normalizedEmail);
    const valid = member ? await bcrypt.compare(password, member.password) : false;
    if (!member || !valid || member.is_disabled) {
      await recordLoginAttempt(emailKey, false);
      await recordLoginAttempt(ipKey, false);
      return NextResponse.json({ error: 'Email 或密碼錯誤，無法開啟臉部辨識' }, { status: 401 });
    }

    const passkeys = await db
      .prepare('SELECT credential_id, transports FROM member_passkeys WHERE member_id = ?')
      .all(member.id);

    const { rpName, rpID } = webAuthnContext(request);
    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userName: normalizedEmail,
      userDisplayName: member.name,
      attestationType: 'none',
      timeout: 60000,
      excludeCredentials: passkeys.map((p) => ({
        id: p.credential_id,
        transports: parseTransports(p.transports),
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'required',
      },
      preferredAuthenticatorType: 'localDevice',
    });

    const challengeId = await saveChallenge({
      email: normalizedEmail,
      purpose: 'enable',
      challenge: options.challenge,
    });

    return NextResponse.json({ options, challengeId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: '無法啟動臉部辨識設定' }, { status: 500 });
  }
}
