const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { touchLastSeen } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET env var is required');

function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

function signToken(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '90d' });
}

function verifyToken(token) {
  const payload = jwt.verify(token, JWT_SECRET);
  return payload.sub;
}

function getTokenFromHeader(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' ? token : null;
}

// Mirar el panel de admin no cuenta como "usar la app": si no, la cuenta del
// admin siempre se vería activa por el solo hecho de revisar la lista.
const isAdminRoute = (req) => req.path.startsWith('/api/admin');

// Requires a valid token; rejects the request otherwise.
function requireAuth(req, res, next) {
  const token = getTokenFromHeader(req);
  if (!token) return res.status(401).json({ error: 'missing token' });
  try {
    req.userId = verifyToken(token);
    if (!isAdminRoute(req)) touchLastSeen(req.userId); // no se espera, no debe frenar el pedido
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}

// Attaches req.userId when a valid token is present; never rejects.
function optionalAuth(req, _res, next) {
  const token = getTokenFromHeader(req);
  if (token) {
    try {
      req.userId = verifyToken(token);
      if (!isAdminRoute(req)) touchLastSeen(req.userId);
    } catch {
      // ignore invalid/expired token for optional auth
    }
  }
  next();
}

module.exports = { hashPassword, comparePassword, signToken, requireAuth, optionalAuth };
