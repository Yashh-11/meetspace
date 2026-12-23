import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), name: user.name, email: user.email }, env.jwtSecret, {
    expiresIn: '7d',
  });
}

export function setAuthCookie(res, token) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(env.cookieName, { path: '/' });
}

export function readToken(req) {
  const fromCookie = req.cookies?.[env.cookieName];
  if (fromCookie) return fromCookie;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return null;
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret);
  } catch {
    return null;
  }
}

/** Attaches req.user when a valid token is present; never rejects. */
export async function attachUser(req, _res, next) {
  const token = readToken(req);
  if (!token) return next();
  const payload = verifyToken(token);
  if (!payload) return next();
  const user = await User.findById(payload.sub).lean();
  if (user) req.user = { id: String(user._id), name: user.name, email: user.email };
  return next();
}

/** Rejects when no valid session. */
export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'You must be signed in' });
  return next();
}
