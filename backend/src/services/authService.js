const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');
const userModel = require('../models/userModel');

const AVATAR_PALETTE = ['#7656B8', '#5B3E96', '#8E6FD1', '#39294F', '#6B4FA6', '#9B7EDE'];

function signToken(user) {
  if (!env.jwt.secret) {
    throw new ApiError(500, 'JWT_SECRET is not configured on the server.', 'SERVER_CONFIG_ERROR');
  }
  return jwt.sign(
    { sub: user.id, email: user.email },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

async function register(payload) {
  const existing = await userModel.findByEmail(payload.email);
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(payload.password, env.bcryptRounds);
  const avatarColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

  const user = await userModel.createUser({
    fullName: payload.fullName,
    email: payload.email,
    passwordHash,
    academicLevel: payload.academicLevel || 'Undergraduate',
    institution: payload.institution || null,
    branch: payload.branch || null,
    semester: payload.semester || null,
    targetExam: payload.targetExam || null,
    dailyStudyGoalHours: payload.dailyStudyGoalHours || 3.0,
    avatarColor
  });

  const token = signToken(user);
  return { user, token };
}

async function login({ email, password }) {
  const userWithPass = await userModel.findByEmail(email);
  if (!userWithPass) {
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const isValid = await bcrypt.compare(password, userWithPass.password_hash);
  if (!isValid) {
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const user = await userModel.findById(userWithPass.id);
  const token = signToken(user);
  return { user, token };
}

async function getProfile(userId) {
  const user = await userModel.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User profile not found.', 'NOT_FOUND');
  }
  return user;
}

async function updateProfile(userId, fields) {
  return userModel.updateProfile(userId, fields);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const userWithPass = await userModel.findByIdWithPassword(userId);
  if (!userWithPass) {
    throw new ApiError(404, 'User not found.', 'NOT_FOUND');
  }

  const isMatch = await bcrypt.compare(currentPassword, userWithPass.password_hash);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect.', 'INVALID_PASSWORD');
  }

  const newHash = await bcrypt.hash(newPassword, env.bcryptRounds);
  await userModel.updatePassword(userId, newHash);
  return { updated: true };
}

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword
};
