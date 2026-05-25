import { NextResponse } from 'next/server';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import db from '@/lib/db';
import { normalizeEmail, parseTransports, saveChallenge, webAuthnContext } from '@/lib/passkeys';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const { email } = await request.json();
    const normalizedEmail = normalizeEmail(email);
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return NextResponse.json({ error: '請先輸入正確的 Email' }, { status: 400 });
    }

    const member = await db
      .prepare('SELECT id, is_disabled FROM members WHERE email = ?')
      .get(normalizedEmail);
    if (!member || member.is_disabled) {
      return NextResponse.json({ error: '找不到可用的臉部辨識登入設定' }, { status: 404 });
    }

    const passkeys = await db
      .prepare('SELECT credential_id, transports FROM member_passkeys WHERE member_id = ?')
      .all(member.id);
    if (passkeys.length === 0) {
      return NextResponse.json(
        { error: '此帳號尚未開啟臉部辨識登入', code: 'PASSKEY_NOT_ENABLED' },
        { status: 404 }
      );
    }

    const { rpID } = webAuthnContext(request);
    const options = await generateAuthenticationOptions({
      rpID,
      timeout: 60000,
      userVerification: 'required',
      allowCredentials: passkeys.map((p) => ({
        id: p.credential_id,
        transports: parseTransports(p.transports),
      })),
    });

    const challengeId = await saveChallenge({
      email: normalizedEmail,
      purpose: 'authentication',
      challenge: options.challenge,
    });

    return NextResponse.json({ options, challengeId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: '無法啟動臉部辨識登入' }, { status: 500 });
  }
}
