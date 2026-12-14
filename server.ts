import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  STATE_COOKIE_NAME,
  buildPkceChallenge,
  consumeOAuthState,
  createOAuthState,
  getRedirectUri,
  hashPassword,
  isAllowedMutationOrigin,
  isHttpsApp,
  renderOAuthCallbackHtml,
  sha256Hex,
  verifyFirebaseIdToken,
  verifyPassword,
} from './server/oauthHelpers.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT']) || 3000;
const DB_DIR = path.resolve(__dirname, 'backend');
const DB_PATH = path.resolve(DB_DIR, 'jobtrack.db');
const UPLOADS_DIR = path.resolve(DB_DIR, 'uploads', 'avatars');

let FIREBASE_PROJECT_ID = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const parsed = JSON.parse(cfgRaw) as { projectId?: string };
  if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
    FIREBASE_PROJECT_ID = parsed.projectId.trim();
  }
} catch {
  // Optional if firebase-applet-config.json is absent
}

fs.mkdirSync(DB_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

const VALID_STATUSES = [
  'Applied',
  'Under Review',
  'Interview Scheduled',
  'Technical Round',
  'HR Round',
  'Offered',
  'Rejected',
] as const;

const VALID_EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Contract',
  'Internship',
  'Freelance',
] as const;

const INTERVIEW_STAGES = new Set<string>([
  'Interview Scheduled',
  'Technical Round',
  'HR Round',
]);

const PROGRESSED_TO_INTERVIEW = new Set<string>([
  'Interview Scheduled',
  'Technical Round',
  'HR Round',
  'Offered',
]);

const ALLOWED_SORT_COLUMNS: Record<string, string> = {
  application_date: 'application_date',
  interview_date: 'interview_date',
  company_name: 'company_name',
  created_at: 'created_at',
  updated_at: 'updated_at',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/;
const LOCAL_AVATAR_RE = /^\/api\/uploads\/avatars\/[a-f0-9-]+\.(png|jpg|webp)$/;
const SAFE_AVATAR_FILENAME_RE = /^[a-f0-9-]+\.(png|jpg|webp)$/;

interface UserRow {
  id: number;
  email: string;
  password_hash: string | null;
  auth_provider: string;
  google_sub: string | null;
  google_email: string | null;
  google_connected_at: string | null;
  full_name: string;
  avatar_url: string;
  phone: string;
  location: string;
  headline: string;
  linkedin_url: string;
  portfolio_url: string;
  weekly_goal: number;
  default_employment_type: string;
  default_source: string;
  currency_symbol: string;
  reminder_days_before: number;
  compact_table: number;
  created_at: string;
  updated_at: string;
}

interface ApplicationRow {
  id: number;
  user_id: number;
  company_name: string;
  job_title: string;
  description: string;
  location: string;
  employment_type: string;
  salary_range: string;
  job_url: string;
  application_source: string;
  application_date: string;
  interview_date: string | null;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface ValidationErrorItem {
  field: string;
  message: string;
}

interface AuthedRequest extends Request {
  currentUser?: UserRow;
}

function initSchema() {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255),
      auth_provider VARCHAR(32) NOT NULL DEFAULT 'email',
      google_sub VARCHAR(128) UNIQUE,
      google_email VARCHAR(160),
      google_connected_at DATETIME,
      full_name VARCHAR(160) NOT NULL,
      avatar_url TEXT NOT NULL DEFAULT '',
      phone VARCHAR(48) NOT NULL DEFAULT '',
      location VARCHAR(160) NOT NULL DEFAULT '',
      headline VARCHAR(200) NOT NULL DEFAULT '',
      linkedin_url VARCHAR(512) NOT NULL DEFAULT '',
      portfolio_url VARCHAR(512) NOT NULL DEFAULT '',
      weekly_goal INTEGER NOT NULL DEFAULT 8,
      default_employment_type VARCHAR(64) NOT NULL DEFAULT 'Full-time',
      default_source VARCHAR(80) NOT NULL DEFAULT 'LinkedIn',
      currency_symbol VARCHAR(8) NOT NULL DEFAULT '$',
      reminder_days_before INTEGER NOT NULL DEFAULT 2,
      compact_table INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash VARCHAR(64) PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      company_name VARCHAR(160) NOT NULL,
      job_title VARCHAR(160) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location VARCHAR(160) NOT NULL DEFAULT '',
      employment_type VARCHAR(64) NOT NULL DEFAULT 'Full-time',
      salary_range VARCHAR(120) NOT NULL DEFAULT '',
      job_url VARCHAR(512) NOT NULL DEFAULT '',
      application_source VARCHAR(80) NOT NULL DEFAULT 'LinkedIn',
      application_date VARCHAR(20) NOT NULL,
      interview_date VARCHAR(20),
      status VARCHAR(48) NOT NULL DEFAULT 'Applied',
      notes TEXT NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Non-destructive migration for existing applications table without user_id
  const columns = db.prepare('PRAGMA table_info(applications)').all() as Array<{ name: string }>;
  const hasUserId = columns.some((c) => c.name === 'user_id');
  if (!hasUserId) {
    db.exec('ALTER TABLE applications ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE');
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_applications_user ON applications(user_id);
    CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
    CREATE INDEX IF NOT EXISTS idx_applications_app_date ON applications(application_date);
    CREATE INDEX IF NOT EXISTS idx_applications_iv_date ON applications(interview_date);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `);
}

function formatOffsetDate(daysOffset: number): string {
  const dt = new Date();
  dt.setHours(12, 0, 0, 0);
  dt.setDate(dt.getDate() + daysOffset);
  return dt.toISOString().slice(0, 10);
}

function getSampleSeedRecords() {
  return [
    {
      company_name: 'Stripe',
      job_title: 'Senior Frontend Engineer',
      description:
        'Build resilient checkout and billing dashboard components in React and TypeScript with high accessibility standards.',
      location: 'San Francisco, CA (Hybrid)',
      employment_type: 'Full-time',
      salary_range: '$175,000 - $205,000',
      job_url: 'https://stripe.com/jobs',
      application_source: 'Referral',
      application_date: formatOffsetDate(-24),
      interview_date: formatOffsetDate(3),
      status: 'Technical Round',
      notes:
        'Completed recruiter screen with positive feedback. System design and React architecture round scheduled with staff engineers.',
    },
    {
      company_name: 'Linear',
      job_title: 'Product Engineer',
      description:
        'Craft high-speed, local-first project management experiences with crisp keyboard interactions and sync reliability.',
      location: 'Remote (US / EU)',
      employment_type: 'Full-time',
      salary_range: '$165,000 - $195,000',
      job_url: 'https://linear.app/careers',
      application_source: 'Company Website',
      application_date: formatOffsetDate(-31),
      interview_date: formatOffsetDate(-4),
      status: 'Offered',
      notes:
        'Received verbal and written offer package. Reviewing equity vesting schedule and start date options.',
    },
    {
      company_name: 'Datadog',
      job_title: 'Full-Stack Software Engineer',
      description:
        'Develop real-time observability dashboards and query APIs handling high-cardinality telemetry metrics.',
      location: 'New York, NY',
      employment_type: 'Full-time',
      salary_range: '$160,000 - $188,000',
      job_url: 'https://careers.datadoghq.com',
      application_source: 'LinkedIn',
      application_date: formatOffsetDate(-18),
      interview_date: formatOffsetDate(6),
      status: 'Interview Scheduled',
      notes:
        'Hiring manager call confirmed. Prepare examples of high-throughput API pagination and SQL performance tuning.',
    },
    {
      company_name: 'Figma',
      job_title: 'Design Systems Engineer',
      description:
        'Partner with product designers to evolve shared component primitives, tokens, and performance benchmarks.',
      location: 'San Francisco, CA',
      employment_type: 'Full-time',
      salary_range: '$180,000 - $210,000',
      job_url: 'https://www.figma.com/careers',
      application_source: 'Referral',
      application_date: formatOffsetDate(-14),
      interview_date: formatOffsetDate(1),
      status: 'HR Round',
      notes:
        'Final behavioral and compensation alignment discussion with recruiting lead.',
    },
    {
      company_name: 'Vercel',
      job_title: 'Senior Software Engineer, DX',
      description:
        'Improve developer build workflows, deployment observability, and edge runtime diagnostics.',
      location: 'Remote (US)',
      employment_type: 'Full-time',
      salary_range: '$170,000 - $195,000',
      job_url: 'https://vercel.com/careers',
      application_source: 'Company Website',
      application_date: formatOffsetDate(-9),
      interview_date: null,
      status: 'Under Review',
      notes:
        'Application confirmed in review by engineering manager. Shared open-source portfolio link.',
    },
    {
      company_name: 'Plaid',
      job_title: 'Backend Engineer, Core APIs',
      description:
        'Design reliable financial data aggregation services, schema validation pipelines, and customer webhooks.',
      location: 'San Francisco, CA (Hybrid)',
      employment_type: 'Full-time',
      salary_range: '$168,000 - $192,000',
      job_url: 'https://plaid.com/careers',
      application_source: 'Recruiter',
      application_date: formatOffsetDate(-5),
      interview_date: null,
      status: 'Applied',
      notes:
        'Submitted tailored resume highlighting Python FastAPI and SQLite/PostgreSQL service design.',
    },
    {
      company_name: 'Atlassian',
      job_title: 'Frontend Platform Engineer',
      description:
        'Build accessible enterprise collaboration tables, filtering pipelines, and analytics views across Jira.',
      location: 'Austin, TX (Remote)',
      employment_type: 'Full-time',
      salary_range: '$155,000 - $178,000',
      job_url: 'https://www.atlassian.com/company/careers',
      application_source: 'LinkedIn',
      application_date: formatOffsetDate(-48),
      interview_date: formatOffsetDate(-29),
      status: 'Rejected',
      notes:
        'Completed technical screen. Good feedback on TypeScript craft; role filled internally.',
    },
    {
      company_name: 'Notion',
      job_title: 'Full-Stack Product Engineer',
      description:
        'Ship collaborative workspace features, structured database views, and fast client state synchronization.',
      location: 'San Francisco, CA',
      employment_type: 'Full-time',
      salary_range: '$172,000 - $200,000',
      job_url: 'https://www.notion.so/careers',
      application_source: 'Wellfound',
      application_date: formatOffsetDate(-40),
      interview_date: formatOffsetDate(9),
      status: 'Technical Round',
      notes:
        'Take-home UI architecture exercise approved. Pairing session scheduled next week.',
    },
    {
      company_name: 'Shopify',
      job_title: 'Senior Web Engineer',
      description:
        'Optimize merchant admin analytics and real-time order workflows serving millions of storefronts.',
      location: 'Remote (North America)',
      employment_type: 'Full-time',
      salary_range: '$158,000 - $182,000',
      job_url: 'https://www.shopify.com/careers',
      application_source: 'LinkedIn',
      application_date: formatOffsetDate(-65),
      interview_date: formatOffsetDate(-45),
      status: 'Rejected',
      notes:
        'Reached technical panel; decided to focus on roles with closer product-engineering scope.',
    },
    {
      company_name: 'Retool',
      job_title: 'Solutions & UI Engineer',
      description:
        'Work on visual app builder components, SQL query runners, and enterprise SaaS workflow integrations.',
      location: 'New York, NY (Hybrid)',
      employment_type: 'Contract',
      salary_range: '$95/hr - $115/hr',
      job_url: 'https://retool.com/careers',
      application_source: 'Recruiter',
      application_date: formatOffsetDate(-2),
      interview_date: null,
      status: 'Applied',
      notes:
        '6-month contract-to-hire option. Awaiting initial recruiter scheduling.',
    },
    {
      company_name: 'Ramp',
      job_title: 'Software Engineer, Financial Analytics',
      description:
        'Build spend intelligence dashboards, anomaly views, and real-time reporting endpoints in Python and React.',
      location: 'New York, NY',
      employment_type: 'Full-time',
      salary_range: '$175,000 - $205,000',
      job_url: 'https://ramp.com/careers',
      application_source: 'Referral',
      application_date: formatOffsetDate(-78),
      interview_date: formatOffsetDate(-54),
      status: 'Offered',
      notes:
        'Strong engineering loop. Received competitive offer after final team matching call.',
    },
    {
      company_name: 'Cloudflare',
      job_title: 'Dashboard Experience Engineer',
      description:
        'Develop intuitive network analytics tables, traffic charts, and zero-trust configuration flows.',
      location: 'Austin, TX (Hybrid)',
      employment_type: 'Full-time',
      salary_range: '$152,000 - $176,000',
      job_url: 'https://www.cloudflare.com/careers',
      application_source: 'Indeed',
      application_date: formatOffsetDate(-12),
      interview_date: null,
      status: 'Under Review',
      notes:
        'Recruiter confirmed profile forwarded to the Core Dashboard team.',
    },
  ];
}

function seedForUser(userId: number, force = false): number {
  const row = db
    .prepare('SELECT COUNT(*) as count FROM applications WHERE user_id = ?')
    .get(userId) as { count: number };
  if (row.count > 0 && !force) return 0;
  if (force) {
    db.prepare('DELETE FROM applications WHERE user_id = ?').run(userId);
  }
  const insert = db.prepare(`
    INSERT INTO applications (
      user_id, company_name, job_title, description, location, employment_type,
      salary_range, job_url, application_source, application_date,
      interview_date, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const records = getSampleSeedRecords();
  for (const item of records) {
    insert.run(
      userId,
      item.company_name,
      item.job_title,
      item.description,
      item.location,
      item.employment_type,
      item.salary_range,
      item.job_url,
      item.application_source,
      item.application_date,
      item.interview_date,
      item.status,
      item.notes
    );
  }
  return records.length;
}

function createUserSession(userId: number): string {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    tokenHash,
    userId,
    expiresAt
  );
  return rawToken;
}

function deleteUserSession(rawToken: string | undefined): void {
  if (!rawToken) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(rawToken));
}

function resolveUserFromCookie(req: Request): UserRow | null {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!rawToken) return null;
  const tokenHash = sha256Hex(rawToken);
  const session = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: number; expires_at: string } | undefined;
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as unknown as
    | UserRow
    | undefined;
  return user || null;
}

function serializeUser(user: UserRow) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    avatar_url: user.avatar_url || '',
    phone: user.phone || '',
    location: user.location || '',
    headline: user.headline || '',
    linkedin_url: user.linkedin_url || '',
    portfolio_url: user.portfolio_url || '',
    auth_provider: user.auth_provider,
    has_password: Boolean(user.password_hash),
    google_connected: Boolean(user.google_sub),
    google_email: user.google_email,
    google_connected_at: user.google_connected_at,
    created_at: user.created_at,
  };
}

function serializeSettings(user: UserRow) {
  return {
    full_name: user.full_name,
    email: user.email,
    target_role: user.headline || 'Full-Stack Software Engineer',
    location: user.location || '',
    weekly_goal: user.weekly_goal,
    portfolio_url: user.portfolio_url || '',
    default_employment_type: user.default_employment_type,
    default_source: user.default_source,
    currency_symbol: user.currency_symbol,
    reminder_days_before: user.reminder_days_before,
    compact_table: Boolean(user.compact_table),
  };
}

function getCookieBaseOptions(req: Request) {
  const secure = isHttpsApp() || req.secure || req.headers['x-forwarded-proto'] === 'https';
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  };
}

function getStateCookieOptions(req: Request) {
  const secure = isHttpsApp() || req.secure || req.headers['x-forwarded-proto'] === 'https';
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    path: '/auth/callback',
  };
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateSafeUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'URL must start with http:// or https://';
    }
    if (!parsed.hostname) return 'URL must include a valid domain name.';
    return null;
  } catch {
    return 'Please enter a valid URL starting with http:// or https://.';
  }
}

function validateAvatarInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (LOCAL_AVATAR_RE.test(trimmed)) return null;
  if (trimmed.startsWith('data:image/')) {
    if (trimmed.length > 2_200_000) return 'Profile image must be 1.5 MB or smaller.';
    if (!DATA_IMAGE_RE.test(trimmed)) {
      return 'Profile image must be a valid PNG, JPEG, or WebP file.';
    }
    return null;
  }
  return validateSafeUrl(trimmed);
}

function detectImageExtensionFromBytes(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function upsertVerifiedGoogleUser(params: {
  googleSub: string;
  googleEmail: string;
  fullName: string;
  picture: string;
  linkUserId: number | null;
}): { user?: UserRow; isNewUser: boolean; error?: string } {
  const { googleSub, googleEmail, fullName, picture, linkUserId } = params;
  const nowIso = new Date().toISOString();
  let targetUser: UserRow | undefined;
  let isNewUser = false;

  if (linkUserId) {
    const alreadyLinked = db
      .prepare('SELECT id FROM users WHERE google_sub = ?')
      .get(googleSub) as { id: number } | undefined;
    if (alreadyLinked && alreadyLinked.id !== linkUserId) {
      return {
        isNewUser: false,
        error: 'This Google account is already linked to another JobTrack account.',
      };
    }
    const current = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(linkUserId) as unknown as UserRow | undefined;
    if (current) {
      const nextProvider = current.password_hash ? 'both' : 'google';
      const nextAvatar = current.avatar_url || picture;
      db.prepare(
        `UPDATE users
         SET google_sub = ?, google_email = ?, google_connected_at = ?,
             auth_provider = ?, avatar_url = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).run(googleSub, googleEmail, nowIso, nextProvider, nextAvatar, current.id);
      targetUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(current.id) as unknown as UserRow;
      return { user: targetUser, isNewUser: false };
    }
  }

  targetUser = db
    .prepare('SELECT * FROM users WHERE google_sub = ?')
    .get(googleSub) as unknown as UserRow | undefined;
  if (targetUser) {
    if (!targetUser.avatar_url && picture) {
      db.prepare('UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        picture,
        targetUser.id
      );
      targetUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(targetUser.id) as unknown as UserRow;
    }
    return { user: targetUser, isNewUser: false };
  }

  const byEmail = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
    .get(googleEmail) as unknown as UserRow | undefined;
  if (byEmail) {
    const nextProvider = byEmail.password_hash ? 'both' : 'google';
    const nextAvatar = byEmail.avatar_url || picture;
    db.prepare(
      `UPDATE users
       SET google_sub = ?, google_email = ?, google_connected_at = ?,
           auth_provider = ?, avatar_url = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(googleSub, googleEmail, nowIso, nextProvider, nextAvatar, byEmail.id);
    targetUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(byEmail.id) as unknown as UserRow;
    return { user: targetUser, isNewUser: false };
  }

  const inserted = db
    .prepare(
      `INSERT INTO users (
        email, password_hash, auth_provider, google_sub, google_email,
        google_connected_at, full_name, avatar_url
      ) VALUES (?, NULL, 'google', ?, ?, ?, ?, ?)`
    )
    .run(
      googleEmail,
      googleSub,
      googleEmail,
      nowIso,
      fullName || googleEmail.split('@')[0],
      picture
    );
  const newId = Number(inserted.lastInsertRowid);
  isNewUser = true;
  targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(newId) as unknown as UserRow;
  return { user: targetUser, isNewUser };
}

function validateApplicationPayload(body: Record<string, unknown>, partial = false) {
  const errors: ValidationErrorItem[] = [];
  const data: Record<string, string | null> = {};

  const checkRequiredString = (field: string, label: string, maxLen = 160) => {
    const raw = body[field];
    if (raw === undefined) {
      if (!partial) errors.push({ field, message: `${label} is required.` });
      return;
    }
    if (typeof raw !== 'string' || !raw.trim()) {
      errors.push({ field, message: `${label} cannot be empty.` });
      return;
    }
    const trimmed = raw.trim();
    if (trimmed.length > maxLen) {
      errors.push({ field, message: `${label} must be ${maxLen} characters or fewer.` });
      return;
    }
    data[field] = trimmed;
  };

  const checkOptionalString = (field: string, label: string, maxLen: number, fallback = '') => {
    const raw = body[field];
    if (raw === undefined) {
      if (!partial) data[field] = fallback;
      return;
    }
    if (raw === null) {
      data[field] = '';
      return;
    }
    if (typeof raw !== 'string') {
      errors.push({ field, message: `${label} must be text.` });
      return;
    }
    const trimmed = raw.trim();
    if (trimmed.length > maxLen) {
      errors.push({ field, message: `${label} must be ${maxLen} characters or fewer.` });
      return;
    }
    data[field] = trimmed;
  };

  checkRequiredString('company_name', 'Company Name', 160);
  checkRequiredString('job_title', 'Job Title', 160);
  checkRequiredString('location', 'Location', 160);
  checkOptionalString('description', 'Job Description', 5000);
  checkOptionalString('salary_range', 'Salary Range', 120);
  checkOptionalString('application_source', 'Application Source', 80, 'LinkedIn');
  checkOptionalString('notes', 'Notes', 5000);

  if (body.employment_type !== undefined || !partial) {
    const emp = typeof body.employment_type === 'string' ? body.employment_type.trim() : 'Full-time';
    if (!VALID_EMPLOYMENT_TYPES.includes(emp as (typeof VALID_EMPLOYMENT_TYPES)[number])) {
      errors.push({ field: 'employment_type', message: 'Invalid employment type selected.' });
    } else {
      data.employment_type = emp;
    }
  }

  if (body.status !== undefined || !partial) {
    const st = typeof body.status === 'string' ? body.status.trim() : 'Applied';
    if (!VALID_STATUSES.includes(st as (typeof VALID_STATUSES)[number])) {
      errors.push({ field: 'status', message: 'Invalid application status selected.' });
    } else {
      data.status = st;
    }
  }

  if (body.job_url !== undefined || !partial) {
    const rawUrl = typeof body.job_url === 'string' ? body.job_url.trim() : '';
    if (rawUrl.length > 512) {
      errors.push({ field: 'job_url', message: 'Job URL must be 512 characters or fewer.' });
    } else {
      const urlErr = validateSafeUrl(rawUrl);
      if (urlErr) errors.push({ field: 'job_url', message: urlErr });
      else data.job_url = rawUrl;
    }
  }

  if (body.application_date !== undefined || !partial) {
    const appDate = typeof body.application_date === 'string' ? body.application_date.trim() : '';
    if (!appDate) errors.push({ field: 'application_date', message: 'Application Date is required.' });
    else if (!isValidIsoDate(appDate)) errors.push({ field: 'application_date', message: 'Application Date must be YYYY-MM-DD.' });
    else data.application_date = appDate;
  }

  if (body.interview_date !== undefined || !partial) {
    const rawIv = body.interview_date;
    if (rawIv === null || rawIv === undefined || (typeof rawIv === 'string' && !rawIv.trim())) {
      data.interview_date = null;
    } else if (typeof rawIv === 'string' && isValidIsoDate(rawIv.trim())) {
      data.interview_date = rawIv.trim();
    } else {
      errors.push({ field: 'interview_date', message: 'Interview Date must be YYYY-MM-DD.' });
    }
  }

  return { errors, data };
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function deriveInterviewType(statusValue: string): string {
  if (statusValue === 'Technical Round') return 'Technical Round';
  if (statusValue === 'HR Round') return 'HR Round';
  if (statusValue === 'Offered') return 'Final Offer Review';
  if (statusValue === 'Rejected') return 'Completed Interview';
  return 'Initial / Recruiter Screen';
}

function daysBetween(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T12:00:00Z`).getTime();
  const end = new Date(`${endIso}T12:00:00Z`).getTime();
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}

function buildInterviewItems(records: ApplicationRow[]) {
  const todayIso = formatOffsetDate(0);
  const items = [];
  for (const app of records) {
    if (!app.interview_date || !isValidIsoDate(app.interview_date)) continue;
    const daysUntil = daysBetween(todayIso, app.interview_date);
    const isCompleted = daysUntil < 0 || app.status === 'Offered' || app.status === 'Rejected';
    items.push({
      id: app.id,
      company_name: app.company_name,
      job_title: app.job_title,
      location: app.location,
      salary_range: app.salary_range,
      job_url: app.job_url,
      interview_date: app.interview_date,
      interview_type: deriveInterviewType(app.status),
      interview_notes: app.notes,
      interview_status: isCompleted ? 'Completed' : 'Upcoming',
      application_status: app.status,
      days_until: daysUntil,
    });
  }
  return items;
}

function buildStatusDistribution(records: ApplicationRow[]) {
  const total = records.length;
  const counts: Record<string, number> = {};
  for (const st of VALID_STATUSES) counts[st] = 0;
  for (const rec of records) {
    counts[rec.status] = (counts[rec.status] || 0) + 1;
  }
  return VALID_STATUSES.map((status) => ({
    status,
    count: counts[status],
    percentage: total > 0 ? Number(((counts[status] / total) * 100).toFixed(1)) : 0,
  }));
}

function buildMonthlySeries(records: ApplicationRow[]) {
  const map = new Map<string, { applications: number; interviews: number; offers: number }>();
  for (const rec of records) {
    const ym = (rec.application_date || '').slice(0, 7);
    if (ym.length !== 7) continue;
    const bucket = map.get(ym) || { applications: 0, interviews: 0, offers: 0 };
    bucket.applications += 1;
    if (PROGRESSED_TO_INTERVIEW.has(rec.status) || Boolean(rec.interview_date)) {
      bucket.interviews += 1;
    }
    if (rec.status === 'Offered') {
      bucket.offers += 1;
    }
    map.set(ym, bucket);
  }
  const sorted = Array.from(map.keys()).sort().slice(-8);
  return sorted.map((month) => {
    const val = map.get(month)!;
    return {
      month,
      label: formatMonthLabel(month),
      applications: val.applications,
      interviews: val.interviews,
      offers: val.offers,
    };
  });
}

function parseIdParam(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function requireOriginCheck(req: Request, res: Response, next: NextFunction) {
  if (!isAllowedMutationOrigin(req)) {
    res.status(403).json({ detail: 'Forbidden request origin.' });
    return;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = resolveUserFromCookie(req);
  if (!user) {
    res.status(401).json({ detail: 'Authentication required. Please sign in to continue.' });
    return;
  }
  req.currentUser = user;
  next();
}

initSchema();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'jobtrack-api', database: 'sqlite' });
  });

  // ---------------------------------------------------------------------------
  // Authentication & Google OAuth 2.0 / OIDC Routes
  // ---------------------------------------------------------------------------
  app.get('/api/auth/config', (_req: Request, res: Response) => {
    const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
    const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
    const oauthRedirectConfigured = Boolean(clientId && clientSecret);
    const firebaseGoogleEnabled = Boolean(FIREBASE_PROJECT_ID);
    res.json({
      google_configured: firebaseGoogleEnabled || oauthRedirectConfigured,
      firebase_google_enabled: firebaseGoogleEnabled,
      oauth_redirect_configured: oauthRedirectConfigured,
      callback_url: getRedirectUri('/auth/callback'),
    });
  });

  app.get('/api/uploads/avatars/:filename', (req: Request, res: Response) => {
    const filename = String(req.params['filename'] || '');
    if (!SAFE_AVATAR_FILENAME_RE.test(filename)) {
      res.status(400).json({ detail: 'Invalid avatar filename.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR) || !fs.existsSync(targetPath)) {
      res.status(404).json({ detail: 'Avatar not found.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const user = resolveUserFromCookie(req);
    res.json({
      authenticated: Boolean(user),
      user: user ? serializeUser(user) : null,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(serializeUser(req.currentUser!));
  });

  app.post('/api/auth/register', requireOriginCheck, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: ValidationErrorItem[] = [];

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const seedSample = body.seed_sample_data !== false;

    if (fullName.length < 2 || fullName.length > 160) {
      errors.push({ field: 'full_name', message: 'Full name must be at least 2 characters.' });
    }
    if (!email || !EMAIL_RE.test(email) || email.length > 160) {
      errors.push({ field: 'email', message: 'Please enter a valid email address.' });
    }
    if (password.length < 8 || password.length > 128) {
      errors.push({ field: 'password', message: 'Password must be at least 8 characters.' });
    }

    if (errors.length > 0) {
      res.status(422).json({ detail: 'Please fix the highlighted fields.', errors });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
      .get(email) as { id: number } | undefined;
    if (existing) {
      res.status(409).json({
        detail: 'An account with this email address already exists. Please sign in instead.',
        errors: [{ field: 'email', message: 'This email is already registered.' }],
      });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (email, password_hash, auth_provider, full_name)
         VALUES (?, ?, 'email', ?)`
      )
      .run(email, passwordHash, fullName);

    const newUserId = Number(result.lastInsertRowid);
    if (seedSample) {
      seedForUser(newUserId, false);
    }

    const token = createUserSession(newUserId);
    res.cookie(SESSION_COOKIE_NAME, token, {
      ...getCookieBaseOptions(req),
      maxAge: SESSION_TTL_MS,
    });

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(newUserId) as unknown as UserRow;
    res.status(201).json(serializeUser(user));
  });

  app.post('/api/auth/login', requireOriginCheck, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !EMAIL_RE.test(email) || !password) {
      res.status(422).json({
        detail: 'Please enter your email address and password.',
        errors: [
          ...(!email || !EMAIL_RE.test(email)
            ? [{ field: 'email', message: 'Enter a valid email address.' }]
            : []),
          ...(!password ? [{ field: 'password', message: 'Password is required.' }] : []),
        ],
      });
      return;
    }

    const user = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
      .get(email) as unknown as UserRow | undefined;

    if (!user) {
      res.status(401).json({ detail: 'Invalid email or password.' });
      return;
    }

    if (!user.password_hash) {
      res.status(400).json({
        detail: 'This account uses Google Sign-In. Please click Continue with Google.',
      });
      return;
    }

    if (!verifyPassword(password, user.password_hash)) {
      res.status(401).json({ detail: 'Invalid email or password.' });
      return;
    }

    const token = createUserSession(user.id);
    res.cookie(SESSION_COOKIE_NAME, token, {
      ...getCookieBaseOptions(req),
      maxAge: SESSION_TTL_MS,
    });
    res.json(serializeUser(user));
  });

  app.post('/api/auth/logout', requireOriginCheck, (req: Request, res: Response) => {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteUserSession(rawToken);
    res.clearCookie(SESSION_COOKIE_NAME, getCookieBaseOptions(req));
    res.json({ message: 'Signed out successfully.' });
  });

  app.post('/api/auth/google/firebase', requireOriginCheck, async (req: Request, res: Response) => {
    if (!FIREBASE_PROJECT_ID) {
      res.status(503).json({
        detail: 'Firebase Google authentication is not configured on this server.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const idToken = typeof body.id_token === 'string' ? body.id_token.trim() : '';
    const seedSample = body.seed_sample_data === true;
    if (!idToken) {
      res.status(400).json({ detail: 'A valid Google ID token is required.' });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(idToken, FIREBASE_PROJECT_ID);
      const currentUser = resolveUserFromCookie(req);
      const outcome = upsertVerifiedGoogleUser({
        googleSub: verified.sub,
        googleEmail: verified.email,
        fullName: verified.name,
        picture: verified.picture,
        linkUserId: currentUser ? currentUser.id : null,
      });

      if (outcome.error || !outcome.user) {
        res.status(409).json({
          detail: outcome.error || 'Could not link Google account.',
        });
        return;
      }

      if (outcome.isNewUser && seedSample) {
        seedForUser(outcome.user.id, false);
      }

      const rawSession = createUserSession(outcome.user.id);
      res.cookie(SESSION_COOKIE_NAME, rawSession, {
        ...getCookieBaseOptions(req),
        maxAge: SESSION_TTL_MS,
      });

      res.json({
        ...serializeUser(outcome.user),
        is_new_user: outcome.isNewUser,
      });
    } catch (err) {
      res.status(401).json({
        detail:
          err instanceof Error
            ? err.message
            : 'Google authentication token could not be verified.',
      });
    }
  });

  app.get('/api/auth/google/url', (req: Request, res: Response) => {
    const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
    const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
    if (!clientId || !clientSecret) {
      res.status(503).json({
        detail:
          'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets.',
      });
      return;
    }

    const existingUser = resolveUserFromCookie(req);
    const { state, nonce, codeVerifier } = createOAuthState(existingUser ? existingUser.id : null);

    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...getStateCookieOptions(req),
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: buildPkceChallenge(codeVerifier),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    res.json({ url: `${GOOGLE_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, getStateCookieOptions(req));

    const stateEntry = consumeOAuthState(state, stateNonce);
    if (error || !code || !stateEntry) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state.'));
      return;
    }

    const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
    const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
    if (!clientId || !clientSecret) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Google OAuth credentials are not configured.'));
      return;
    }

    try {
      const tokenResp = await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          code,
          code_verifier: stateEntry.codeVerifier,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        id_token?: string;
        error?: string;
      };
      if (!tokenResp.ok || !tokenData.id_token) {
        throw new Error(tokenData.error || 'Google token exchange failed.');
      }

      // Verify ID token on the backend with Google's tokeninfo endpoint
      const verifyResp = await fetch(
        `${GOOGLE_TOKENINFO_URL}?${new URLSearchParams({ id_token: tokenData.id_token }).toString()}`
      );
      const claims = (await verifyResp.json()) as {
        aud?: string;
        iss?: string;
        sub?: string;
        email?: string;
        email_verified?: string;
        name?: string;
        picture?: string;
      };

      const validIssuer =
        claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
      if (!verifyResp.ok || claims.aud !== clientId || !validIssuer) {
        throw new Error('Google ID token verification failed.');
      }

      let fullName = (claims.name || '').trim();
      let picture = (claims.picture || '').trim();
      const googleSub = (claims.sub || '').trim();
      const googleEmail = (claims.email || '').trim().toLowerCase();
      const emailVerified = String(claims.email_verified || '').toLowerCase() === 'true';

      if ((!fullName || !picture) && tokenData.access_token) {
        const uiResp = await fetch(GOOGLE_USERINFO_URL, {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (uiResp.ok) {
          const ui = (await uiResp.json()) as { name?: string; picture?: string };
          fullName = fullName || (ui.name || '').trim();
          picture = picture || (ui.picture || '').trim();
        }
      }

      if (!googleSub || !googleEmail || !emailVerified) {
        res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'A verified Google email address is required.'));
        return;
      }

      const nowIso = new Date().toISOString();
      let targetUser: UserRow | undefined;

      // Case 1: Linking Google to a currently signed-in account from Account Settings
      if (stateEntry.linkUserId) {
        const alreadyLinked = db
          .prepare('SELECT id FROM users WHERE google_sub = ?')
          .get(googleSub) as { id: number } | undefined;
        if (alreadyLinked && alreadyLinked.id !== stateEntry.linkUserId) {
          res
            .status(400)
            .type('html')
            .send(
              renderOAuthCallbackHtml(
                false,
                'This Google account is already linked to another JobTrack account.'
              )
            );
          return;
        }
        const current = db
          .prepare('SELECT * FROM users WHERE id = ?')
          .get(stateEntry.linkUserId) as unknown as UserRow | undefined;
        if (current) {
          const nextProvider = current.password_hash ? 'both' : 'google';
          const nextAvatar = current.avatar_url || picture;
          db.prepare(
            `UPDATE users
             SET google_sub = ?, google_email = ?, google_connected_at = ?,
                 auth_provider = ?, avatar_url = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
          ).run(googleSub, googleEmail, nowIso, nextProvider, nextAvatar, current.id);
          targetUser = db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(current.id) as unknown as UserRow;
        }
      }

      // Case 2: Returning Google user
      if (!targetUser) {
        targetUser = db
          .prepare('SELECT * FROM users WHERE google_sub = ?')
          .get(googleSub) as unknown as UserRow | undefined;
        if (targetUser && !targetUser.avatar_url && picture) {
          db.prepare('UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
            picture,
            targetUser.id
          );
          targetUser = db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(targetUser.id) as unknown as UserRow;
        }
      }

      // Case 3: Prevent duplicate account for same email — link Google to existing email user
      if (!targetUser) {
        const byEmail = db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
          .get(googleEmail) as unknown as UserRow | undefined;
        if (byEmail) {
          const nextProvider = byEmail.password_hash ? 'both' : 'google';
          const nextAvatar = byEmail.avatar_url || picture;
          db.prepare(
            `UPDATE users
             SET google_sub = ?, google_email = ?, google_connected_at = ?,
                 auth_provider = ?, avatar_url = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
          ).run(googleSub, googleEmail, nowIso, nextProvider, nextAvatar, byEmail.id);
          targetUser = db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(byEmail.id) as unknown as UserRow;
        } else {
          // Case 4: Brand-new Google user signup
          const inserted = db
            .prepare(
              `INSERT INTO users (
                email, password_hash, auth_provider, google_sub, google_email,
                google_connected_at, full_name, avatar_url
              ) VALUES (?, NULL, 'google', ?, ?, ?, ?, ?)`
            )
            .run(
              googleEmail,
              googleSub,
              googleEmail,
              nowIso,
              fullName || googleEmail.split('@')[0],
              picture
            );
          const newId = Number(inserted.lastInsertRowid);
          targetUser = db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(newId) as unknown as UserRow;
        }
      }

      const rawSession = createUserSession(targetUser.id);
      res.cookie(SESSION_COOKIE_NAME, rawSession, {
        ...getCookieBaseOptions(req),
        maxAge: SESSION_TTL_MS,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Google OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Google sign-in could not be verified.'));
    }
  });

  // ---------------------------------------------------------------------------
  // Profile & Account Settings Routes (Authenticated)
  // ---------------------------------------------------------------------------
  app.post(
    '/api/profile/avatar',
    requireOriginCheck,
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const imageData = typeof body.image_data === 'string' ? body.image_data.trim() : '';
      const match = DATA_IMAGE_RE.exec(imageData);
      if (!match) {
        res.status(422).json({
          detail: 'Please upload a valid PNG, JPEG, or WebP image.',
          errors: [{ field: 'avatar_url', message: 'Image must be PNG, JPEG, or WebP.' }],
        });
        return;
      }

      const rawBuffer = Buffer.from(match[2], 'base64');
      if (rawBuffer.length === 0 || rawBuffer.length > 1_500_000) {
        res.status(422).json({
          detail: 'Profile image must be 1.5 MB or smaller.',
          errors: [{ field: 'avatar_url', message: 'Profile photo must be 1.5 MB or smaller.' }],
        });
        return;
      }

      const detectedExt = detectImageExtensionFromBytes(rawBuffer);
      if (!detectedExt) {
        res.status(422).json({
          detail: 'Uploaded file is not a valid PNG, JPEG, or WebP image.',
          errors: [{ field: 'avatar_url', message: 'Invalid image file signature.' }],
        });
        return;
      }

      const filename = `${crypto.randomUUID()}.${detectedExt}`;
      const filePath = path.resolve(UPLOADS_DIR, filename);
      fs.writeFileSync(filePath, rawBuffer);

      // Clean up old local avatar file if user previously uploaded one
      const previousUrl = req.currentUser!.avatar_url || '';
      if (LOCAL_AVATAR_RE.test(previousUrl)) {
        const oldName = path.basename(previousUrl);
        if (SAFE_AVATAR_FILENAME_RE.test(oldName)) {
          const oldPath = path.resolve(UPLOADS_DIR, oldName);
          if (oldPath.startsWith(UPLOADS_DIR) && fs.existsSync(oldPath)) {
            try {
              fs.unlinkSync(oldPath);
            } catch {
              // Best-effort cleanup
            }
          }
        }
      }

      const avatarUrl = `/api/uploads/avatars/${filename}`;
      const userId = req.currentUser!.id;
      db.prepare('UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        avatarUrl,
        userId
      );
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
      res.status(201).json({ avatar_url: avatarUrl, user: serializeUser(updated) });
    }
  );

  app.put('/api/profile', requireOriginCheck, requireAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: ValidationErrorItem[] = [];
    const currentUser = req.currentUser!;

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const requestedEmail =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : currentUser.email;
    const avatarUrl = typeof body.avatar_url === 'string' ? body.avatar_url.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const location = typeof body.location === 'string' ? body.location.trim() : '';
    const headline = typeof body.headline === 'string' ? body.headline.trim() : '';
    const linkedinUrl = typeof body.linkedin_url === 'string' ? body.linkedin_url.trim() : '';
    const portfolioUrl = typeof body.portfolio_url === 'string' ? body.portfolio_url.trim() : '';

    if (fullName.length < 2 || fullName.length > 160) {
      errors.push({ field: 'full_name', message: 'Full name must be between 2 and 160 characters.' });
    }

    let nextEmail = currentUser.email;
    if (requestedEmail !== currentUser.email.toLowerCase()) {
      if (currentUser.google_sub) {
        errors.push({
          field: 'email',
          message: 'Email address is verified by your connected Google account and cannot be changed here.',
        });
      } else if (!requestedEmail || !EMAIL_RE.test(requestedEmail) || requestedEmail.length > 160) {
        errors.push({ field: 'email', message: 'Please enter a valid email address.' });
      } else {
        const duplicate = db
          .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
          .get(requestedEmail, currentUser.id) as { id: number } | undefined;
        if (duplicate) {
          res.status(409).json({
            detail: 'This email address is already registered to another account.',
            errors: [{ field: 'email', message: 'This email address is already in use.' }],
          });
          return;
        }
        nextEmail = requestedEmail;
      }
    }

    const avatarErr = validateAvatarInput(avatarUrl);
    if (avatarErr) errors.push({ field: 'avatar_url', message: avatarErr });
    if (phone.length > 48) errors.push({ field: 'phone', message: 'Phone number is too long.' });
    if (phone && !/^[+\d\s().-]{7,48}$/.test(phone)) {
      errors.push({ field: 'phone', message: 'Enter a valid phone number.' });
    }
    if (location.length > 160) errors.push({ field: 'location', message: 'Location is too long.' });
    if (headline.length > 200) {
      errors.push({ field: 'headline', message: 'Professional headline must be 200 characters or fewer.' });
    }
    const linkedinErr = validateSafeUrl(linkedinUrl);
    if (linkedinErr) errors.push({ field: 'linkedin_url', message: linkedinErr });
    const portfolioErr = validateSafeUrl(portfolioUrl);
    if (portfolioErr) errors.push({ field: 'portfolio_url', message: portfolioErr });

    if (errors.length > 0) {
      res.status(422).json({ detail: 'Please fix the highlighted profile fields.', errors });
      return;
    }

    const userId = currentUser.id;
    db.prepare(
      `UPDATE users
       SET full_name = ?, email = ?, avatar_url = ?, phone = ?, location = ?,
           headline = ?, linkedin_url = ?, portfolio_url = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(fullName, nextEmail, avatarUrl, phone, location, headline, linkedinUrl, portfolioUrl, userId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
    res.json(serializeUser(updated));
  });

  app.put(
    '/api/account/password',
    requireOriginCheck,
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
      const newPassword = typeof body.new_password === 'string' ? body.new_password : '';
      const user = req.currentUser!;

      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(422).json({
          detail: 'New password must be at least 8 characters.',
          errors: [{ field: 'new_password', message: 'Password must be at least 8 characters.' }],
        });
        return;
      }

      if (user.password_hash) {
        if (!currentPassword || !verifyPassword(currentPassword, user.password_hash)) {
          res.status(400).json({
            detail: 'Current password is incorrect.',
            errors: [{ field: 'current_password', message: 'Current password is incorrect.' }],
          });
          return;
        }
      }

      const nextHash = hashPassword(newPassword);
      const nextProvider = user.google_sub ? 'both' : 'email';
      db.prepare(
        `UPDATE users SET password_hash = ?, auth_provider = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
      ).run(nextHash, nextProvider, user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
      res.json({ message: 'Password updated successfully.', user: serializeUser(updated) });
    }
  );

  app.delete('/api/account', requireOriginCheck, requireAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const confirmation = typeof body.confirmation === 'string' ? body.confirmation.trim() : '';
    if (confirmation.toUpperCase() !== 'DELETE') {
      res.status(400).json({
        detail: 'Please type DELETE to confirm permanent account deletion.',
      });
      return;
    }

    const userId = req.currentUser!.id;
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteUserSession(rawToken);
    db.prepare('DELETE FROM applications WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    res.clearCookie(SESSION_COOKIE_NAME, getCookieBaseOptions(req));
    res.json({ message: 'Your account and job applications have been permanently deleted.' });
  });

  // ---------------------------------------------------------------------------
  // User-Scoped Job Applications CRUD
  // ---------------------------------------------------------------------------
  app.post('/api/applications', requireOriginCheck, requireAuth, (req: AuthedRequest, res: Response) => {
    const { errors, data } = validateApplicationPayload((req.body ?? {}) as Record<string, unknown>, false);
    if (errors.length > 0) {
      res.status(422).json({
        detail: 'Validation failed. Please check the highlighted fields.',
        errors,
      });
      return;
    }

    const userId = req.currentUser!.id;
    const stmt = db.prepare(`
      INSERT INTO applications (
        user_id, company_name, job_title, description, location, employment_type,
        salary_range, job_url, application_source, application_date,
        interview_date, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      userId,
      data.company_name,
      data.job_title,
      data.description,
      data.location,
      data.employment_type,
      data.salary_range,
      data.job_url,
      data.application_source,
      data.application_date,
      data.interview_date,
      data.status,
      data.notes
    );

    const created = db
      .prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?')
      .get(Number(result.lastInsertRowid), userId) as unknown as ApplicationRow;

    res.status(201).json(created);
  });

  app.get('/api/applications', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.currentUser!.id;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const sortBy = typeof req.query.sort_by === 'string' ? req.query.sort_by : 'application_date';
    const sortOrder = typeof req.query.sort_order === 'string' ? req.query.sort_order.toLowerCase() : 'desc';

    const whereClauses: string[] = ['user_id = ?'];
    const params: (string | number)[] = [userId];

    if (search) {
      const term = `%${search.toLowerCase()}%`;
      whereClauses.push(
        '(LOWER(company_name) LIKE ? OR LOWER(job_title) LIKE ? OR LOWER(location) LIKE ? OR LOWER(application_source) LIKE ? OR LOWER(notes) LIKE ?)'
      );
      params.push(term, term, term, term, term);
    }

    if (statusFilter && statusFilter !== 'All') {
      if (!VALID_STATUSES.includes(statusFilter as (typeof VALID_STATUSES)[number])) {
        res.status(400).json({ detail: 'Invalid status filter value.' });
        return;
      }
      whereClauses.push('status = ?');
      params.push(statusFilter);
    }

    const sortColumn = ALLOWED_SORT_COLUMNS[sortBy] || 'application_date';
    const orderDirection = sortOrder === 'asc' ? 'ASC' : 'DESC';

    const sql = `
      SELECT * FROM applications
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY ${sortColumn} ${orderDirection}, id DESC
    `;

    const rows = db.prepare(sql).all(...params) as unknown as ApplicationRow[];
    res.json(rows);
  });

  app.post(
    '/api/applications/seed-demo',
    requireOriginCheck,
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const inserted = seedForUser(req.currentUser!.id, true);
      res.status(201).json({
        message: `Loaded ${inserted} sample job applications.`,
        count: inserted,
      });
    }
  );

  app.get('/api/applications/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = parseIdParam(String(req.params.id));
    if (!id) {
      res.status(400).json({ detail: 'Invalid application ID.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?')
      .get(id, req.currentUser!.id) as unknown as ApplicationRow | undefined;
    if (!row) {
      res.status(404).json({ detail: `Application with id ${id} was not found.` });
      return;
    }
    res.json(row);
  });

  app.put('/api/applications/:id', requireOriginCheck, requireAuth, (req: AuthedRequest, res: Response) => {
    const id = parseIdParam(String(req.params.id));
    if (!id) {
      res.status(400).json({ detail: 'Invalid application ID.' });
      return;
    }
    const userId = req.currentUser!.id;
    const existing = db
      .prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?')
      .get(id, userId) as unknown as ApplicationRow | undefined;
    if (!existing) {
      res.status(404).json({ detail: `Application with id ${id} was not found.` });
      return;
    }

    const { errors, data } = validateApplicationPayload((req.body ?? {}) as Record<string, unknown>, true);
    if (errors.length > 0) {
      res.status(422).json({
        detail: 'Validation failed. Please check the highlighted fields.',
        errors,
      });
      return;
    }

    const allowedFields = [
      'company_name',
      'job_title',
      'description',
      'location',
      'employment_type',
      'salary_range',
      'job_url',
      'application_source',
      'application_date',
      'interview_date',
      'status',
      'notes',
    ] as const;

    const setParts: string[] = [];
    const values: (string | number | null)[] = [];
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(data, field)) {
        setParts.push(`${field} = ?`);
        values.push(data[field]);
      }
    }

    if (setParts.length > 0) {
      setParts.push('updated_at = CURRENT_TIMESTAMP');
      const sql = `UPDATE applications SET ${setParts.join(', ')} WHERE id = ? AND user_id = ?`;
      db.prepare(sql).run(...values, id, userId);
    }

    const updated = db
      .prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?')
      .get(id, userId) as unknown as ApplicationRow;
    res.json(updated);
  });

  app.delete('/api/applications/:id', requireOriginCheck, requireAuth, (req: AuthedRequest, res: Response) => {
    const id = parseIdParam(String(req.params.id));
    if (!id) {
      res.status(400).json({ detail: 'Invalid application ID.' });
      return;
    }
    const result = db
      .prepare('DELETE FROM applications WHERE id = ? AND user_id = ?')
      .run(id, req.currentUser!.id);
    if (Number(result.changes) === 0) {
      res.status(404).json({ detail: `Application with id ${id} was not found.` });
      return;
    }
    res.json({ message: 'Application deleted successfully.', id });
  });

  // ---------------------------------------------------------------------------
  // User-Scoped Dashboard, Interviews, Analytics & Settings
  // ---------------------------------------------------------------------------
  app.get('/api/dashboard/stats', requireAuth, (req: AuthedRequest, res: Response) => {
    const records = db
      .prepare(
        'SELECT * FROM applications WHERE user_id = ? ORDER BY application_date DESC, id DESC'
      )
      .all(req.currentUser!.id) as unknown as ApplicationRow[];
    const total = records.length;

    const applied = records.filter((r) => r.status === 'Applied').length;
    const underReview = records.filter((r) => r.status === 'Under Review').length;
    const interviews = records.filter((r) => INTERVIEW_STAGES.has(r.status)).length;
    const offers = records.filter((r) => r.status === 'Offered').length;
    const rejections = records.filter((r) => r.status === 'Rejected').length;
    const activePipeline = total - rejections;

    const responded = records.filter((r) => r.status !== 'Applied').length;
    const reachedInterview = records.filter(
      (r) => PROGRESSED_TO_INTERVIEW.has(r.status) || Boolean(r.interview_date)
    ).length;

    const responseRate = total > 0 ? Number(((responded / total) * 100).toFixed(1)) : 0;
    const interviewRate = total > 0 ? Number(((reachedInterview / total) * 100).toFixed(1)) : 0;
    const offerRate = total > 0 ? Number(((offers / total) * 100).toFixed(1)) : 0;

    const upcomingInterviews = buildInterviewItems(records)
      .filter((item) => item.interview_status === 'Upcoming')
      .sort((a, b) => a.interview_date.localeCompare(b.interview_date))
      .slice(0, 6);

    res.json({
      total_applications: total,
      applied,
      under_review: underReview,
      interviews,
      offers,
      rejections,
      active_pipeline: activePipeline,
      response_rate: responseRate,
      interview_rate: interviewRate,
      offer_rate: offerRate,
      status_distribution: buildStatusDistribution(records),
      monthly_activity: buildMonthlySeries(records),
      recent_applications: records.slice(0, 6),
      upcoming_interviews: upcomingInterviews,
    });
  });

  app.get('/api/interviews', requireAuth, (req: AuthedRequest, res: Response) => {
    const filterStatus = typeof req.query.status === 'string' ? req.query.status.toLowerCase() : '';
    const records = db
      .prepare(
        "SELECT * FROM applications WHERE user_id = ? AND interview_date IS NOT NULL AND interview_date != ''"
      )
      .all(req.currentUser!.id) as unknown as ApplicationRow[];

    const items = buildInterviewItems(records);
    const upcomingCount = items.filter((item) => item.interview_status === 'Upcoming').length;
    const completedCount = items.filter((item) => item.interview_status === 'Completed').length;

    let filtered = items;
    if (filterStatus === 'upcoming' || filterStatus === 'completed') {
      const target = filterStatus === 'upcoming' ? 'Upcoming' : 'Completed';
      filtered = items.filter((item) => item.interview_status === target);
    }

    filtered.sort((a, b) => {
      if (a.interview_status !== b.interview_status) {
        return a.interview_status === 'Upcoming' ? -1 : 1;
      }
      return a.interview_status === 'Upcoming'
        ? a.interview_date.localeCompare(b.interview_date)
        : b.interview_date.localeCompare(a.interview_date);
    });

    res.json({
      total: items.length,
      upcoming_count: upcomingCount,
      completed_count: completedCount,
      interviews: filtered,
    });
  });

  app.get('/api/analytics', requireAuth, (req: AuthedRequest, res: Response) => {
    const records = db
      .prepare('SELECT * FROM applications WHERE user_id = ?')
      .all(req.currentUser!.id) as unknown as ApplicationRow[];
    const total = records.length;

    const reachedInterview = records.filter(
      (r) => PROGRESSED_TO_INTERVIEW.has(r.status) || Boolean(r.interview_date)
    ).length;
    const offers = records.filter((r) => r.status === 'Offered').length;
    const activeOpportunities = records.filter((r) => r.status !== 'Rejected').length;

    const dayDiffs: number[] = [];
    for (const r of records) {
      if (
        r.application_date &&
        r.interview_date &&
        isValidIsoDate(r.application_date) &&
        isValidIsoDate(r.interview_date)
      ) {
        const diff = daysBetween(r.application_date, r.interview_date);
        if (diff >= 0) dayDiffs.push(diff);
      }
    }
    const avgDays =
      dayDiffs.length > 0
        ? Number((dayDiffs.reduce((sum, n) => sum + n, 0) / dayDiffs.length).toFixed(1))
        : null;

    const aggregateBy = (field: 'application_source' | 'employment_type') => {
      const map = new Map<string, { total: number; interviews: number; offers: number }>();
      for (const rec of records) {
        const key = rec[field] || 'Other';
        const bucket = map.get(key) || { total: 0, interviews: 0, offers: 0 };
        bucket.total += 1;
        if (PROGRESSED_TO_INTERVIEW.has(rec.status) || Boolean(rec.interview_date)) {
          bucket.interviews += 1;
        }
        if (rec.status === 'Offered') {
          bucket.offers += 1;
        }
        map.set(key, bucket);
      }
      return Array.from(map.entries())
        .map(([name, vals]) => ({
          name,
          total: vals.total,
          interviews: vals.interviews,
          offers: vals.offers,
          conversion_rate:
            vals.total > 0 ? Number(((vals.interviews / vals.total) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.total - a.total);
    };

    res.json({
      total_applications: total,
      interview_conversion_rate:
        total > 0 ? Number(((reachedInterview / total) * 100).toFixed(1)) : 0,
      offer_conversion_rate: total > 0 ? Number(((offers / total) * 100).toFixed(1)) : 0,
      active_opportunities: activeOpportunities,
      avg_days_to_interview: avgDays,
      monthly_trends: buildMonthlySeries(records),
      status_distribution: buildStatusDistribution(records),
      source_breakdown: aggregateBy('application_source'),
      employment_type_breakdown: aggregateBy('employment_type'),
    });
  });

  app.get('/api/settings', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(serializeSettings(req.currentUser!));
  });

  app.put('/api/settings', requireOriginCheck, requireAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: ValidationErrorItem[] = [];

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const targetRole = typeof body.target_role === 'string' ? body.target_role.trim() : '';
    const location = typeof body.location === 'string' ? body.location.trim() : '';
    const weeklyGoal = Number(body.weekly_goal);
    const portfolioUrl = typeof body.portfolio_url === 'string' ? body.portfolio_url.trim() : '';
    const defaultEmploymentType =
      typeof body.default_employment_type === 'string' ? body.default_employment_type.trim() : 'Full-time';
    const defaultSource = typeof body.default_source === 'string' ? body.default_source.trim() : 'LinkedIn';
    const currencySymbol = typeof body.currency_symbol === 'string' ? body.currency_symbol.trim() : '$';
    const reminderDaysBefore = Number(body.reminder_days_before ?? 2);
    const compactTable = Boolean(body.compact_table);

    if (!fullName || fullName.length > 160) errors.push({ field: 'full_name', message: 'Full name is required.' });
    if (targetRole.length > 200) errors.push({ field: 'target_role', message: 'Target role is too long.' });
    if (location.length > 160) errors.push({ field: 'location', message: 'Location is too long.' });
    if (!Number.isInteger(weeklyGoal) || weeklyGoal < 1 || weeklyGoal > 100) {
      errors.push({ field: 'weekly_goal', message: 'Weekly goal must be between 1 and 100.' });
    }
    const urlErr = validateSafeUrl(portfolioUrl);
    if (urlErr) errors.push({ field: 'portfolio_url', message: urlErr });
    if (!VALID_EMPLOYMENT_TYPES.includes(defaultEmploymentType as (typeof VALID_EMPLOYMENT_TYPES)[number])) {
      errors.push({ field: 'default_employment_type', message: 'Invalid default employment type.' });
    }
    if (!Number.isInteger(reminderDaysBefore) || reminderDaysBefore < 0 || reminderDaysBefore > 30) {
      errors.push({ field: 'reminder_days_before', message: 'Reminder days must be between 0 and 30.' });
    }

    if (errors.length > 0) {
      res.status(422).json({ detail: 'Please fix the highlighted settings fields.', errors });
      return;
    }

    const userId = req.currentUser!.id;
    db.prepare(`
      UPDATE users
      SET full_name = ?, headline = ?, location = ?, weekly_goal = ?,
          portfolio_url = ?, default_employment_type = ?, default_source = ?,
          currency_symbol = ?, reminder_days_before = ?, compact_table = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      fullName,
      targetRole,
      location,
      weeklyGoal,
      portfolioUrl,
      defaultEmploymentType,
      defaultSource || 'LinkedIn',
      currencySymbol || '$',
      reminderDaysBefore,
      compactTable ? 1 : 0,
      userId
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
    res.json(serializeSettings(updated));
  });

  app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      console.error('API Error:', err);
      res.status(500).json({ detail: 'An unexpected server error occurred.' });
      return;
    }
    next(err);
  });

  const isProduction = process.env['NODE_ENV'] === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JobTrack server running on http://0.0.0.0:${PORT} (SQLite: ${DB_PATH})`);
  });
}

startServer();
