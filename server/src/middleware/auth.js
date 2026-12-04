import { sha256 } from '../utils/crypto.js';

export const SESSION_COOKIE = 'eva_session';

export function authenticate(db) {
  const findSession = db.prepare(`
    SELECT u.id, u.email, u.name, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > datetime('now')`);
  return (req, _res, next) => {
    const token = req.cookies?.[SESSION_COOKIE];
    req.user = token ? findSession.get(sha256(token)) || null : null;
    req.sessionToken = token;
    next();
  };
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.', code: 'unauthenticated' });
  next();
}
