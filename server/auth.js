import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { get, run } from './db.js';
import { DATA_DIR, SESSION_COOKIE, SESSION_TTL_MS } from './config.js';

const BCRYPT_ROUNDS = 12;
// Used to keep timing similar when the username does not exist.
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZBqBVjHqKkKQ8vXfW7Zb0k8s0jK1Uu';

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      out[key] = part.slice(idx + 1).trim();
    }
  }
  return out;
}

function generatePassword(length = 16) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/**
 * Creates or rotates the single admin account.
 * ADMIN_USERNAME / ADMIN_PASSWORD come from the hosting environment.
 * Without ADMIN_PASSWORD a strong random password is generated once and logged
 * (and stored in data/admin-credentials.txt) so the owner can sign in.
 */
export async function bootstrapAdmin() {
  const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const existing = get('SELECT * FROM admins WHERE username = ?', [username]);

  if (envPassword.length >= 6) {
    const hash = await bcrypt.hash(envPassword, BCRYPT_ROUNDS);
    if (existing) {
      run('UPDATE admins SET password_hash = ? WHERE id = ?', [hash, existing.id]);
    } else {
      run('INSERT INTO admins (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)', [
        crypto.randomUUID(),
        username,
        hash,
        new Date().toISOString(),
      ]);
    }
    console.log(`[auth] admin account "${username}" configured from environment variables`);
    return;
  }

  if (existing) return;

  const password = generatePassword();
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  run('INSERT INTO admins (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)', [
    crypto.randomUUID(),
    username,
    hash,
    new Date().toISOString(),
  ]);

  try {
    fs.writeFileSync(
      path.join(DATA_DIR, 'admin-credentials.txt'),
      `MANA TELUGU CINEMA - admin credentials\nusername: ${username}\npassword: ${password}\n`,
      { mode: 0o600 },
    );
  } catch {
    /* file is a convenience only */
  }
  console.log(`[admin-bootstrap] username=${username} password=${password}`);
}

export async function verifyCredentials(username, password) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const admin = get('SELECT * FROM admins WHERE username = ?', [cleanUser]);
  if (!admin) {
    await bcrypt.compare(cleanPass, DUMMY_HASH);
    return null;
  }
  const ok = await bcrypt.compare(cleanPass, admin.password_hash);
  return ok ? admin : null;
}

export function createSession(adminId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  run('INSERT INTO sessions (token, admin_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    token,
    adminId,
    new Date(now).toISOString(),
    new Date(now + SESSION_TTL_MS).toISOString(),
  ]);
  run('DELETE FROM sessions WHERE expires_at < ?', [new Date(now).toISOString()]);
  return token;
}

export function destroySession(token) {
  if (!token) return;
  run('DELETE FROM sessions WHERE token = ?', [token]);
}

export function getSessionAdmin(token) {
  if (!token) return null;
  const row = get('SELECT * FROM sessions WHERE token = ?', [token]);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    destroySession(token);
    return null;
  }
  const admin = get('SELECT id, username FROM admins WHERE id = ?', [row.admin_id]);
  return admin || null;
}

export function sessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  return cookies[SESSION_COOKIE] || null;
}

function isSecureRequest(req) {
  return Boolean(req.secure) || String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';
}

export function setSessionCookie(req, res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(req, res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
  });
}

export function requireAdmin(req, res, next) {
  const admin = getSessionAdmin(sessionFromRequest(req));
  if (!admin) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.admin = admin;
  next();
}

/** Simple in-memory login throttle: max 10 attempts per IP per 10 minutes. */
const attempts = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export function loginThrottle(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const record = attempts.get(key);
  if (!record || now - record.first > WINDOW_MS) {
    attempts.set(key, { first: now, count: 1 });
    next();
    return;
  }
  record.count += 1;
  if (record.count > MAX_ATTEMPTS) {
    res.status(429).json({ error: 'Too many login attempts. Please try again in a few minutes.' });
    return;
  }
  next();
}

export function resetThrottle(req) {
  attempts.delete(req.ip || 'unknown');
}
