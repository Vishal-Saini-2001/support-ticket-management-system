const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RevokedToken = require('../models/RevokedToken');
const PasswordResetToken = require('../models/PasswordResetToken');
const emailService = require('./emailService');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const FORGOT_PASSWORD_SUCCESS_MESSAGE =
  'A password reset link has been sent to your email.';

const ADMIN_RESET_DISABLED_MESSAGE = 'Password reset is disabled for admin accounts.';

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function isAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === env.adminSeed.email.trim().toLowerCase();
}

function getPrimaryFrontendUrl() {
  const firstOrigin = env.frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .find(Boolean);
  return (firstOrigin || 'http://localhost:3000').replace(/\/+$/, '');
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn,
    }
  );
}

async function register({ name, email, password }) {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ApiError(409, 'Email is already registered');
  }

  // Always force role to 'user' regardless of incoming payload
  const user = await User.create({
    name,
    email,
    password,
    role: 'user',
  });

  const token = signToken(user);
  return { user: user.toJSON(), token };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const token = signToken(user);
  return { user: user.toJSON(), token };
}

async function logout(token, exp) {
  const tokenHash = hashToken(token);
  const expiresAt = exp
    ? new Date(exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await RevokedToken.findOneAndUpdate(
    { tokenHash },
    { tokenHash, expiresAt },
    { upsert: true, new: true }
  );
}

async function forgotPassword({ email }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (isAdminEmail(normalizedEmail)) {
    throw new ApiError(403, ADMIN_RESET_DISABLED_MESSAGE);
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new ApiError(404, 'No account found with that email.');
  }

  if (user.role === 'admin') {
    throw new ApiError(403, ADMIN_RESET_DISABLED_MESSAGE);
  }

  await PasswordResetToken.deleteMany({ user: user._id });

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + env.passwordResetTokenTtlMinutes * 60 * 1000);

  const resetRecord = await PasswordResetToken.create({
    user: user._id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = `${getPrimaryFrontendUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;

  try {
    await emailService.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      expiresInMinutes: env.passwordResetTokenTtlMinutes,
    });
  } catch (err) {
    await PasswordResetToken.deleteOne({ _id: resetRecord._id });
    throw err;
  }

  return { message: FORGOT_PASSWORD_SUCCESS_MESSAGE };
}

async function resetPassword({ token, password }) {
  const tokenHash = hashToken(String(token || '').trim());

  const resetRecord = await PasswordResetToken.findOneAndUpdate(
    {
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: { usedAt: new Date() },
    },
    { new: true }
  );

  if (!resetRecord) {
    throw new ApiError(400, 'Invalid or expired password reset token');
  }

  const user = await User.findById(resetRecord.user).select('+password');
  if (!user) {
    await PasswordResetToken.deleteMany({ user: resetRecord.user });
    throw new ApiError(400, 'Invalid or expired password reset token');
  }

  if (user.role === 'admin' || isAdminEmail(user.email)) {
    await PasswordResetToken.deleteMany({ user: user._id });
    throw new ApiError(403, ADMIN_RESET_DISABLED_MESSAGE);
  }

  user.password = password;
  await user.save();

  await PasswordResetToken.deleteMany({ user: user._id });

  return { message: 'Password has been reset successfully. You can now sign in.' };
}

module.exports = {
  register,
  login,
  logout,
  forgotPassword,
  resetPassword,
  signToken,
};

