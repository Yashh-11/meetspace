import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { registerSchema, loginSchema, formatZodError } from '../utils/validators.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';

export async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: formatZodError(parsed.error) });
  const { name, email, password } = parsed.data;

  const existing = await User.findOne({ email }).lean();
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash });
  setAuthCookie(res, signToken(user));
  return res.status(201).json({ user: user.toJSON() });
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: formatZodError(parsed.error) });
  const { email, password } = parsed.data;

  const user = await User.findOne({ email });
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });

  // Older or manually edited records may not have a password hash. Treat them
  // like an invalid login instead of passing undefined to bcrypt.compare.
  if (typeof user.passwordHash !== 'string' || !user.passwordHash) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });

  setAuthCookie(res, signToken(user));
  return res.json({ user: user.toJSON() });
}

export async function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({ ok: true });
}

export async function me(req, res) {
  if (!req.user) return res.status(401).json({ error: 'Not signed in' });
  return res.json({ user: req.user });
}
