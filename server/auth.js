import jwt from 'jsonwebtoken';

const secret = process.env.JWT_SECRET || 'vkquiz-local-development-secret';

export function signToken(user) {
  return jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, secret, { expiresIn: '7d' });
}

export function readToken(token) {
  try { return jwt.verify(token, secret); } catch { return null; }
}

export function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  const user = readToken(token);
  if (!user) return res.status(401).json({ error: 'Нужно войти в аккаунт' });
  req.user = user;
  next();
}

export function requireOrganizer(req, res, next) {
  if (req.user?.role !== 'organizer') return res.status(403).json({ error: 'Доступно только организаторам' });
  next();
}
