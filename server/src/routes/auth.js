import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { hashPassword, verifyPassword, randomToken, sha256 } from '../utils/crypto.js';
import { SESSION_COOKIE, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { str } from '../utils/validate.js';
import { config } from '../config.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function authRoutes(db) {
  const r = Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.env === 'test' ? 1000 : 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Please wait a few minutes.', code: 'rate_limited' } });

  function startSession(res, userId) {
    const token = randomToken();
    db.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', ?))`).run(sha256(token), userId, `+${config.sessionDays} days`);
    db.prepare(`DELETE FROM sessions WHERE expires_at <= datetime('now')`).run();
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: config.sessionDays * 86400000, path: '/' });
  }

  r.post('/register', limiter, async (req, res) => {
    const name = str(req.body?.name, 'Name', { min: 1, max: 60 });
    const email = str(req.body?.email, 'Email', { max: 200 }).toLowerCase();
    const password = str(req.body?.password, 'Password', { min: 8, max: 200 });
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.', 'bad_request');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'An account with that email already exists.', 'email_taken');
    const hash = await hashPassword(password);
    const user = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?) RETURNING id, email, name, created_at').get(email, name, hash);
    db.prepare('INSERT INTO settings (user_id) VALUES (?)').run(user.id);
    startSession(res, user.id);
    res.status(201).json({ user });
  });

  r.post('/login', limiter, async (req, res) => {
    const email = str(req.body?.email, 'Email', { max: 200 }).toLowerCase();
    const password = str(req.body?.password, 'Password', { max: 200 });
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    // Always run a hash comparison so timing doesn't reveal whether the email exists.
    const ok = await verifyPassword(password, row?.password_hash || 'scrypt$00$00');
    if (!row || !ok) throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
    startSession(res, row.id);
    res.json({ user: { id: row.id, email: row.email, name: row.name, created_at: row.created_at } });
  });

  r.post('/logout', (req, res) => {
    if (req.sessionToken) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(req.sessionToken));
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => res.json({ user: req.user || null }));

  r.patch('/me', requireAuth, (req, res) => {
    const name = str(req.body?.name, 'Name', { min: 1, max: 60 });
    const user = db.prepare('UPDATE users SET name = ? WHERE id = ? RETURNING id, email, name, created_at').get(name, req.user.id);
    res.json({ user });
  });

  // Permanently delete the account and every piece of data tied to it.
  r.delete('/me', requireAuth, async (req, res) => {
    const password = str(req.body?.password, 'Password', { max: 200 });
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!(await verifyPassword(password, row.password_hash))) throw new HttpError(401, 'Password is incorrect.', 'invalid_credentials');
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  return r;
}
