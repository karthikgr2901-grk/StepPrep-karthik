const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  setAuthCookies,
  clearAuthCookies,
} = require('../utils/tokens');

async function issueSessionTokens(res, user) {
  const accessToken = signAccessToken(user._id.toString());
  const refreshToken = signRefreshToken(user._id.toString());
  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();
  setAuthCookies(res, accessToken, refreshToken);
}

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      return next(new ApiError(409, 'An account with this email already exists', null, 'EMAIL_EXISTS'));
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      passwordHash,
    });

    await issueSessionTokens(res, user);
    return sendSuccess(res, { user: user.toSafeObject() }, 201);
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return next(new ApiError(401, 'Invalid email or password', null, 'INVALID_CREDENTIALS'));
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return next(new ApiError(401, 'Invalid email or password', null, 'INVALID_CREDENTIALS'));
    }

    await issueSessionTokens(res, user);
    return sendSuccess(res, { user: user.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const token = req.cookies?.sp_refresh;
    if (token) {
      try {
        const payload = verifyRefreshToken(token);
        if (payload?.sub) {
          await User.findByIdAndUpdate(payload.sub, { $set: { refreshTokenHash: null } });
        }
      } catch {
        // Clear cookies even if refresh token already expired
      }
    }
    clearAuthCookies(res);
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const token = req.cookies?.sp_refresh;
    if (!token) {
      return next(new ApiError(401, 'Refresh token missing', null, 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      clearAuthCookies(res);
      return next(new ApiError(401, 'Refresh token expired or invalid', null, 'UNAUTHORIZED'));
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      return next(new ApiError(401, 'Invalid refresh token', null, 'UNAUTHORIZED'));
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.refreshTokenHash || user.refreshTokenHash !== hashToken(token)) {
      clearAuthCookies(res);
      return next(new ApiError(401, 'Session is no longer valid', null, 'UNAUTHORIZED'));
    }

    await issueSessionTokens(res, user);
    return sendSuccess(res, { user: user.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return sendSuccess(res, { user: req.user.toSafeObject() });
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const valid = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!valid) {
      return next(new ApiError(400, 'Current password is incorrect', null, 'WRONG_PASSWORD'));
    }

    req.user.passwordHash = await bcrypt.hash(newPassword, 10);
    await issueSessionTokens(res, req.user);
    return sendSuccess(res, { updated: true });
  } catch (err) {
    return next(err);
  }
}

async function deleteAccount(req, res, next) {
  try {
    const { password } = req.body;
    const valid = await bcrypt.compare(password, req.user.passwordHash);
    if (!valid) {
      return next(new ApiError(400, 'Password is incorrect', null, 'WRONG_PASSWORD'));
    }

    const userId = req.user._id;
    const modelNames = Object.keys(mongoose.models).filter((name) => name !== 'User');
    await Promise.all(
      modelNames.map((name) => mongoose.models[name].deleteMany({ user: userId }))
    );
    await User.deleteOne({ _id: userId });

    clearAuthCookies(res);
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  refresh,
  me,
  changePassword,
  deleteAccount,
};
