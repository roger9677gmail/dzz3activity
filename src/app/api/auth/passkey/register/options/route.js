import { NextResponse } from 'next/server';
import { generateRegistrationOptions } from '@simplewebauthn/server';
import db from '@/lib/db';
import { normalizeEmail, saveChallenge, webAuthnContext } from '@/lib/passkeys';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { name, email } = await request.json();
    const normalizedEmail = normalizeEmail(email);
    const displayName = String(name || '').trim();

    if (!displayName || !normalizedEmail) {
      return NextResponse.json({ error: '請先填寫姓名與 Email' }, { status: 400 });
    }
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return NextResponse.json({ error: 'Email 格式不正確' }, { status: 400 });
    }

    const existing = await db.prepare('SELECT id FROM members WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return NextResponse.json({ error: '此 Email 已註冊，請改用登入' }, { status: 409 });
    }

    const { rpName, rpID } = webAuthnContext(request);
    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userName: normalizedEmail,
      userDisplayName: displayName,
      attestationType: 'none',
      timeout: 60000,
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'required',
      },
      preferredAuthenticatorType: 'localDevice',
    });

    const challengeId = await saveChallenge({
      email: normalizedEmail,
      purpose: 'registration',
      challenge: options.challenge,
    });

    return NextResponse.json({ options, challengeId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: '無法啟動臉部辨識註冊' }, { status: 500 });
  }
}
