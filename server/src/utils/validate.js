import { badRequest } from '../middleware/errors.js';

export function str(v, name, { min = 0, max = 10000, optional = false } = {}) {
  if (v === undefined || v === null) {
    if (optional) return undefined;
    throw badRequest(`${name} is required.`);
  }
  if (typeof v !== 'string') throw badRequest(`${name} must be text.`);
  const s = v.trim();
  if (s.length < min) throw badRequest(min === 1 ? `${name} can't be empty.` : `${name} must be at least ${min} characters.`);
  if (s.length > max) throw badRequest(`${name} must be at most ${max} characters.`);
  return s;
}

export function int(v, name) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw badRequest(`Invalid ${name}.`);
  return n;
}

export function oneOf(v, name, values, { optional = false } = {}) {
  if (v === undefined && optional) return undefined;
  if (!values.includes(v)) throw badRequest(`${name} must be one of: ${values.join(', ')}.`);
  return v;
}
