export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = (what = 'Resource') => new HttpError(404, `${what} not found.`, 'not_found');
export const badRequest = (msg) => new HttpError(400, msg, 'bad_request');

// Blocks cross-site form posts: state-changing API calls with a body must be JSON (which forces a CORS preflight).
export function requireJson(req, res, next) {
  const hasBody = Number(req.headers['content-length'] || 0) > 0 || req.headers['transfer-encoding'];
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && hasBody && !String(req.headers['content-type'] || '').includes('application/json')) {
    return res.status(415).json({ error: 'Requests must be JSON.', code: 'unsupported_media_type' });
  }
  next();
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  if (res.headersSent) return res.end();
  res.status(status).json({
    error: status >= 500 && !err.code?.startsWith('llm') ? 'Something went wrong on our side. Please try again.' : err.message,
    code: err.code || (status >= 500 ? 'internal' : 'error'),
  });
}
