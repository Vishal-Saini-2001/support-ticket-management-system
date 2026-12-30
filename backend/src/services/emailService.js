const nodemailer = require('nodemailer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(env.smtp.host);
}

function getTransporter() {
  if (!cachedTransporter) {
    const options = {
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
    };

    if (env.smtp.user || env.smtp.pass) {
      options.auth = {
        user: env.smtp.user,
        pass: env.smtp.pass,
      };
    }

    cachedTransporter = nodemailer.createTransport(options);
  }

  return cachedTransporter;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendPasswordResetEmail({ to, name, resetUrl, expiresInMinutes }) {
  if (!isSmtpConfigured()) {
    if (env.isProduction) {
      throw new ApiError(503, 'Email service is not configured. Please contact support.');
    }

    if (!env.isTest) {
      console.log(
        `[Password Reset] SMTP is not configured. Reset link for ${to} (expires in ${expiresInMinutes} min): ${resetUrl}`
      );
    }

    return { delivered: false, mode: 'console' };
  }

  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(resetUrl);

  const text = [
    `Hi ${name || 'there'},`,
    '',
    'We received a request to reset your Helpdesk password.',
    `Use the link below to set a new password (expires in ${expiresInMinutes} minutes):`,
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111827; line-height: 1.5; max-width: 520px; margin: 0 auto; padding: 24px;">
      <h2 style="font-size: 18px; font-weight: 600; margin: 0 0 12px;">Reset your Helpdesk password</h2>
      <p style="font-size: 14px; margin: 0 0 16px;">Hi ${safeName},</p>
      <p style="font-size: 14px; margin: 0 0 20px;">We received a request to reset your password. Click the button below to choose a new one. This link expires in ${expiresInMinutes} minutes.</p>
      <p style="margin: 0 0 20px;">
        <a href="${safeUrl}" style="display: inline-block; padding: 10px 18px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 4px; font-size: 14px; font-weight: 500;">Reset password</a>
      </p>
      <p style="font-size: 12px; color: #6b7280; margin: 0 0 8px;">Or copy and paste this URL into your browser:</p>
      <p style="font-size: 12px; color: #374151; word-break: break-all; margin: 0 0 20px;">${safeUrl}</p>
      <p style="font-size: 12px; color: #6b7280; margin: 0;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;

  const transporter = getTransporter();
  await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: 'Reset your Helpdesk password',
    text,
    html,
  });

  return { delivered: true, mode: 'smtp' };
}

module.exports = {
  isSmtpConfigured,
  sendPasswordResetEmail,
};
