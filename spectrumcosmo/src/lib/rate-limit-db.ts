import crypto from 'crypto';
import { getDb } from '@/lib/db';

let tablesReady = false;

async function ensureAuthSecurityTables() {
  if (tablesReady) return;
  const sql = getDb();

  await sql`
    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      scope TEXT NOT NULL,
      bucket_key TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      window_expires_at TIMESTAMP NOT NULL,
      PRIMARY KEY (scope, bucket_key)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS auth_captcha_challenges (
      token TEXT PRIMARY KEY,
      answer_hash TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `;

  tablesReady = true;
}

export async function getRateLimitAttempts(scope: string, bucketKey: string): Promise<{
  attempts: number;
  retryAfterSeconds: number;
}> {
  await ensureAuthSecurityTables();
  const sql = getDb();

  const rows = (await sql`
    SELECT
      attempts,
      GREATEST(0, EXTRACT(EPOCH FROM (window_expires_at - NOW())))::int AS seconds_left
    FROM auth_rate_limits
    WHERE scope = ${scope}
      AND bucket_key = ${bucketKey}
      AND window_expires_at > NOW()
  `) as Array<{ attempts: number; seconds_left: number }>;

  const row = rows[0];
  return {
    attempts: row?.attempts ?? 0,
    retryAfterSeconds: row?.seconds_left ?? 0,
  };
}

export async function incrementRateLimit(
  scope: string,
  bucketKey: string,
  windowSeconds: number
): Promise<{ attempts: number; retryAfterSeconds: number }> {
  await ensureAuthSecurityTables();
  const sql = getDb();
  const expiresAt = new Date(Date.now() + windowSeconds * 1000);

  const rows = (await sql`
    INSERT INTO auth_rate_limits (scope, bucket_key, attempts, window_expires_at)
    VALUES (${scope}, ${bucketKey}, 1, ${expiresAt})
    ON CONFLICT (scope, bucket_key) DO UPDATE
    SET
      attempts = CASE
        WHEN auth_rate_limits.window_expires_at <= NOW() THEN 1
        ELSE auth_rate_limits.attempts + 1
      END,
      window_expires_at = CASE
        WHEN auth_rate_limits.window_expires_at <= NOW() THEN EXCLUDED.window_expires_at
        ELSE auth_rate_limits.window_expires_at
      END
    RETURNING
      attempts,
      GREATEST(0, EXTRACT(EPOCH FROM (window_expires_at - NOW())))::int AS seconds_left
  `) as Array<{ attempts: number; seconds_left: number }>;

  const row = rows[0];
  return {
    attempts: row?.attempts ?? 1,
    retryAfterSeconds: row?.seconds_left ?? windowSeconds,
  };
}

export async function clearRateLimit(scope: string, bucketKey: string): Promise<void> {
  await ensureAuthSecurityTables();
  const sql = getDb();
  await sql`
    DELETE FROM auth_rate_limits
    WHERE scope = ${scope} AND bucket_key = ${bucketKey}
  `;
}

function hashCaptchaAnswer(token: string, answer: string): string {
  const secret = process.env.JWT_SECRET || 'spectrumcosmo-captcha-fallback';
  return crypto
    .createHmac('sha256', secret)
    .update(`${token}:${answer.trim()}`)
    .digest('hex');
}

export async function issueCaptchaChallenge() {
  await ensureAuthSecurityTables();
  const sql = getDb();

  const num1 = Math.floor(Math.random() * 10) + 1;
  const num2 = Math.floor(Math.random() * 10) + 1;
  const answer = String(num1 + num2);
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await sql`DELETE FROM auth_captcha_challenges WHERE expires_at <= NOW()`;
  await sql`
    INSERT INTO auth_captcha_challenges (token, answer_hash, expires_at)
    VALUES (${token}, ${hashCaptchaAnswer(token, answer)}, ${expiresAt})
  `;

  return {
    captchaToken: token,
    challenge: `What is ${num1} + ${num2}?`,
  };
}

export async function consumeCaptchaChallenge(
  token?: string,
  answer?: string
): Promise<boolean> {
  if (!token || !answer) return false;
  await ensureAuthSecurityTables();
  const sql = getDb();

  const cleanToken = token.trim();
  const rows = (await sql`
    SELECT answer_hash
    FROM auth_captcha_challenges
    WHERE token = ${cleanToken}
      AND expires_at > NOW()
  `) as Array<{ answer_hash: string }>;

  const row = rows[0];
  if (!row) return false;

  const expected = Buffer.from(row.answer_hash, 'hex');
  const actual = Buffer.from(hashCaptchaAnswer(cleanToken, answer), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return false;
  }

  // Atomic single-use delete
  const deleted = (await sql`
    DELETE FROM auth_captcha_challenges
    WHERE token = ${cleanToken}
    RETURNING token
  `) as Array<{ token: string }>;

  return deleted.length > 0;
}
