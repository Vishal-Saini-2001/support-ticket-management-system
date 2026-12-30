const crypto = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const PasswordResetToken = require('../src/models/PasswordResetToken');
const emailService = require('../src/services/emailService');

describe('Auth API', () => {
  describe('POST /api/auth/register', () => {
    it('registers a user with role "user" even if role "admin" is sent in body', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Alice Tester',
          email: 'alice@example.com',
          password: 'Password123!',
          role: 'admin',
        });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toMatchObject({
        name: 'Alice Tester',
        email: 'alice@example.com',
        role: 'user',
      });
      expect(res.body.user.password).toBeUndefined();

      const userInDb = await User.findOne({ email: 'alice@example.com' });
      expect(userInDb.role).toBe('user');
    });

    it('rejects duplicate email registration with 409', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
      });

      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Clone',
        email: 'alice@example.com',
        password: 'Password123!',
      });

      expect(res.status).toBe(409);
      expect(res.body.message).toBeDefined();
    });

    it('validates input and returns { message, errors } on 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: '123',
      });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Validation failed');
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('POST /api/auth/login & GET /api/auth/me', () => {
    it('logs in a registered user and retrieves profile via /api/auth/me', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Bob User',
        email: 'bob@example.com',
        password: 'Secret123!',
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'Secret123!',
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.token).toBeDefined();

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('bob@example.com');
      expect(meRes.body.user.role).toBe('user');
    });

    it('returns 401 for wrong password and missing token', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Bob User',
        email: 'bob@example.com',
        password: 'Secret123!',
      });

      const badLogin = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'WrongPassword',
      });
      expect(badLogin.status).toBe(401);

      const unauthMe = await request(app).get('/api/auth/me');
      expect(unauthMe.status).toBe(401);
    });

    it('allows login with .local admin email and revokes JWT on logout', async () => {
      await User.create({
        name: 'System Admin',
        email: 'admin@support.local',
        password: 'Admin@123456',
        role: 'admin',
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'admin@support.local',
        password: 'Admin@123456',
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.role).toBe('admin');
      const { token } = loginRes.body;

      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`);
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.message).toBe('Logged out successfully');

      const afterLogoutMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(afterLogoutMe.status).toBe(401);
    });
  });

  describe('POST /api/auth/forgot-password & POST /api/auth/reset-password', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('rejects the configured admin email with 403 and sends no email', async () => {
      const emailSpy = jest.spyOn(emailService, 'sendPasswordResetEmail');

      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'admin@support.local' });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/admin/i);
      expect(emailSpy).not.toHaveBeenCalled();
      expect(await PasswordResetToken.countDocuments()).toBe(0);
    });

    it('rejects any user with admin role with 403 and sends no email', async () => {
      await User.create({
        name: 'Another Admin',
        email: 'ops-admin@example.com',
        password: 'AdminPassword1!',
        role: 'admin',
      });

      const emailSpy = jest.spyOn(emailService, 'sendPasswordResetEmail');

      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'ops-admin@example.com' });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/admin/i);
      expect(emailSpy).not.toHaveBeenCalled();
      expect(await PasswordResetToken.countDocuments()).toBe(0);
    });

    it('returns 404 for unknown email without creating a reset token', async () => {
      const emailSpy = jest.spyOn(emailService, 'sendPasswordResetEmail');

      const res = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'missing@example.com' });

      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/no account found/i);
      expect(emailSpy).not.toHaveBeenCalled();
      expect(await PasswordResetToken.countDocuments()).toBe(0);
    });

    it('creates a hashed reset token, resets password for normal user, and prevents token reuse', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Charlie User',
        email: 'charlie@example.com',
        password: 'OldPassword1!',
      });
      const userId = registerRes.body.user._id || registerRes.body.user.id;

      let capturedResetUrl = '';
      const emailSpy = jest
        .spyOn(emailService, 'sendPasswordResetEmail')
        .mockImplementation(async ({ resetUrl }) => {
          capturedResetUrl = resetUrl;
          return { delivered: true, mode: 'mock' };
        });

      const forgotRes = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'charlie@example.com' });

      expect(forgotRes.status).toBe(200);
      expect(emailSpy).toHaveBeenCalledTimes(1);
      expect(capturedResetUrl).toContain('/reset-password?token=');

      const rawToken = new URL(capturedResetUrl).searchParams.get('token');
      expect(rawToken).toBeTruthy();

      const stored = await PasswordResetToken.findOne({ user: userId });
      expect(stored).not.toBeNull();
      expect(stored.tokenHash).not.toBe(rawToken);

      const resetRes = await request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        password: 'NewPassword2!',
      });

      expect(resetRes.status).toBe(200);
      expect(await PasswordResetToken.countDocuments({ user: userId })).toBe(0);

      // Token cannot be reused
      const replayRes = await request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        password: 'AnotherPassword3!',
      });
      expect(replayRes.status).toBe(400);

      // Old password no longer works; new password works
      const oldLogin = await request(app).post('/api/auth/login').send({
        email: 'charlie@example.com',
        password: 'OldPassword1!',
      });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app).post('/api/auth/login').send({
        email: 'charlie@example.com',
        password: 'NewPassword2!',
      });
      expect(newLogin.status).toBe(200);
    });

    it('rejects expired reset token with 400', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Dana User',
        email: 'dana@example.com',
        password: 'Password123!',
      });
      const userId = registerRes.body.user._id || registerRes.body.user.id;
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await PasswordResetToken.create({
        user: userId,
        tokenHash,
        expiresAt: new Date(Date.now() - 60 * 1000),
      });

      const res = await request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        password: 'NewPassword123!',
      });

      expect(res.status).toBe(400);
    });

    it('blocks resetting password for an admin account even if a token record exists', async () => {
      const admin = await User.create({
        name: 'System Admin',
        email: 'admin@support.local',
        password: 'Admin@123456',
        role: 'admin',
      });
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await PasswordResetToken.create({
        user: admin._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });

      const res = await request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        password: 'HackedPassword1!',
      });

      expect(res.status).toBe(403);
      expect(await PasswordResetToken.countDocuments({ user: admin._id })).toBe(0);

      // Original admin password still works
      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'admin@support.local',
        password: 'Admin@123456',
      });
      expect(loginRes.status).toBe(200);
    });
  });
});

