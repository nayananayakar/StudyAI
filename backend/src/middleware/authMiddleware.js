const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');
const userModel = require('../models/userModel');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  let token = null;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.query && typeof req.query.token === 'string' && req.query.token.trim()) {
    // Allow short-lived token query param strictly for browser-initiated PDF/file downloads if needed
    token = req.query.token.trim();
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please log in.', 'UNAUTHORIZED');
  }

  if (!env.jwt.secret) {
    throw new ApiError(500, 'Server JWT_SECRET is not configured.', 'SERVER_CONFIG_ERROR');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwt.secret);
  } catch (err) {
    throw new ApiError(401, 'Session expired or invalid token. Please log in again.', 'INVALID_TOKEN');
  }

  const user = await userModel.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'User account no longer exists.', 'UNAUTHORIZED');
  }

  req.user = user;
  next();
});

module.exports = { authenticate };
