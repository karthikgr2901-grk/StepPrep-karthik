const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  try {
    let token = req.cookies?.sp_access;

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7);
    }

    if (!token) {
      return next(new ApiError(401, 'Authentication required', null, 'UNAUTHORIZED'));
    }

    const payload = verifyAccessToken(token);
    if (payload.type !== 'access' || !payload.sub) {
      return next(new ApiError(401, 'Invalid access token', null, 'UNAUTHORIZED'));
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new ApiError(401, 'Account not found', null, 'UNAUTHORIZED'));
    }

    req.user = user;
    req.userId = user._id;
    return next();
  } catch {
    return next(new ApiError(401, 'Session expired or invalid', null, 'UNAUTHORIZED'));
  }
}

module.exports = requireAuth;
