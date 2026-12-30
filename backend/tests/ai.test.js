const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Ticket = require('../src/models/Ticket');
const Comment = require('../src/models/Comment');
const AiSummary = require('../src/models/AiSummary');
const ApiError = require('../src/utils/ApiError');
const geminiService = require('../src/services/geminiService');

const waitForAsyncEvents = () => new Promise((resolve) => setTimeout(resolve, 120));

async function createUserAndToken({ name, email, password = 'Password123!', role = 'user' }) {
  if (role === 'admin') {
    await User.create({ name, email, password, role: 'admin' });
    const loginRes = await request(app).post('/api/auth/login').send({ email, password });
    return { token: loginRes.body.token, user: loginRes.body.user };
  }

  const res = await request(app).post('/api/auth/register').send({ name, email, password });
  return { token: res.body.token, user: res.body.user };
}

function makeSummaryJson(label = 'Initial summary bullet') {
  return JSON.stringify({
    sections: [
      {
        key: 'needs_attention',
        title: 'Needs Attention',
        items: [label],
      },
      {
        key: 'overall_workload',
        title: 'Overall Workload',
        items: ['Workload is balanced across active tickets.'],
      },
      {
        key: 'recent_activity',
        title: 'Recent Activity',
        items: [], // Should be dropped automatically
      },
    ],
  });
}

describe('AI Features: Gemini Service, Dashboard Summary & Reply Assistant', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Shared Gemini Service', () => {
    it('extracts text only from model_output text blocks', () => {
      const payload = {
        id: 'inter_123',
        status: 'completed',
        steps: [
          { type: 'thought', signature: 'sig_abc' },
          {
            type: 'model_output',
            content: [
              { type: 'image', data: 'ignored' },
              { type: 'text', text: 'First reply sentence.' },
              { type: 'text', text: '  Second reply sentence.  ' },
            ],
          },
        ],
      };

      expect(geminiService.extractTextFromInteractionResponse(payload)).toBe(
        'First reply sentence.\n\nSecond reply sentence.'
      );
      expect(geminiService.extractTextFromInteractionResponse({})).toBe('');
      expect(geminiService.extractTextFromInteractionResponse({ steps: [] })).toBe('');
    });

    it('calls Interactions endpoint with configured key and model and handles 429 safely', async () => {
      const prevKey = env.gemini.apiKey;
      const prevModel = env.gemini.model;
      env.gemini.apiKey = 'secret-test-key-should-never-leak';
      env.gemini.model = 'gemini-4-hydrogen';

      try {
        const mockFetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            status: 'completed',
            steps: [
              {
                type: 'model_output',
                content: [{ type: 'text', text: 'Draft response text.' }],
              },
            ],
          }),
        });

        const result = await geminiService.generateText({
          input: 'Draft a reply.',
          systemInstruction: 'Be polite.',
          temperature: 0.4,
          maxOutputTokens: 200,
        });

        expect(result).toEqual({
          text: 'Draft response text.',
          model: 'gemini-4-hydrogen',
        });

        expect(mockFetch).toHaveBeenCalledTimes(1);
        const [url, options] = mockFetch.mock.calls[0];
        expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
        expect(options.headers['x-goog-api-key']).toBe('secret-test-key-should-never-leak');
        const body = JSON.parse(options.body);
        expect(body.model).toBe('gemini-4-hydrogen');
        expect(body.store).toBe(false);
        expect(body.system_instruction).toBe('Be polite.');

        // Simulate 429 quota exceeded — must not retry or leak API key
        mockFetch.mockResolvedValueOnce({
          ok: false,
          status: 429,
          json: async () => ({
            error: {
              status: 'RESOURCE_EXHAUSTED',
              message: 'Quota exceeded for secret-test-key-should-never-leak',
            },
          }),
        });

        await expect(
          geminiService.generateText({ input: 'Retry test.' })
        ).rejects.toMatchObject({
          statusCode: 429,
          message: expect.not.stringContaining('secret-test-key-should-never-leak'),
        });
        expect(mockFetch).toHaveBeenCalledTimes(2);
      } finally {
        env.gemini.apiKey = prevKey;
        env.gemini.model = prevModel;
      }
    });

    it('fails cleanly when GEMINI_API_KEY is missing', async () => {
      const prevKey = env.gemini.apiKey;
      env.gemini.apiKey = '';
      try {
        await expect(geminiService.generateText({ input: 'Hi' })).rejects.toMatchObject({
          statusCode: 503,
        });
      } finally {
        env.gemini.apiKey = prevKey;
      }
    });

    it('maps empty model output and failed status to 502', async () => {
      const prevKey = env.gemini.apiKey;
      env.gemini.apiKey = 'test-key';
      try {
        jest
          .spyOn(global, 'fetch')
          .mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ status: 'completed', steps: [] }),
          })
          .mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ status: 'failed', steps: [] }),
          });

        await expect(geminiService.generateText({ input: 'Empty' })).rejects.toMatchObject({
          statusCode: 502,
        });
        await expect(geminiService.generateText({ input: 'Failed' })).rejects.toMatchObject({
          statusCode: 502,
        });
      } finally {
        env.gemini.apiKey = prevKey;
      }
    });
  });

  describe('Access Control & Validation', () => {
    it('blocks unauthenticated (401) and regular user (403) access to all AI endpoints', async () => {
      const user = await createUserAndToken({ name: 'Regular User', email: 'regular@example.com' });
      const ticketRes = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          title: 'Cannot export invoice PDF',
          description: 'Clicking export throws a blank page.',
          category: 'Billing',
        });
      const ticketId = ticketRes.body.data._id;

      // Unauthenticated
      expect((await request(app).post('/api/ai/dashboard-summary')).status).toBe(401);
      expect(
        (await request(app).post(`/api/ai/tickets/${ticketId}/suggest-reply`)).status
      ).toBe(401);

      // Regular user
      expect(
        (
          await request(app)
            .post('/api/ai/dashboard-summary')
            .set('Authorization', `Bearer ${user.token}`)
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`/api/ai/tickets/${ticketId}/suggest-reply`)
            .set('Authorization', `Bearer ${user.token}`)
        ).status
      ).toBe(403);
    });

    it('validates ticketId and returns 404 for missing ticket', async () => {
      const admin = await createUserAndToken({
        name: 'Admin',
        email: 'admin-val@example.com',
        role: 'admin',
      });

      const invalidRes = await request(app)
        .post('/api/ai/tickets/not-a-valid-id/suggest-reply')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(invalidRes.status).toBe(400);

      const missingRes = await request(app)
        .post('/api/ai/tickets/507f1f77bcf86cd799439011/suggest-reply')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(missingRes.status).toBe(404);
    });
  });

  describe('Automatic AI Dashboard Summary', () => {
    it('handles empty ticket dataset without calling Gemini', async () => {
      const admin = await createUserAndToken({
        name: 'Admin',
        email: 'admin-empty@example.com',
        role: 'admin',
      });
      const spy = jest.spyOn(geminiService, 'generateText');

      const res = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.summary).toEqual({ isEmpty: true, sections: [] });
      expect(res.body.data.generatedAt).toBeTruthy();
      expect(spy).not.toHaveBeenCalled();
    });

    it('generates once, caches across loads, invalidates on ticket changes, and regenerates on next visit', async () => {
      const user = await createUserAndToken({
        name: 'Vishal Customer',
        email: 'vishal-secret-pii@example.com',
      });
      const admin = await createUserAndToken({
        name: 'Admin',
        email: 'admin-sum@example.com',
        role: 'admin',
      });

      const spy = jest
        .spyOn(geminiService, 'generateText')
        .mockResolvedValueOnce({ text: makeSummaryJson('First generated alert.'), model: 'gemini-4-hydrogen' })
        .mockResolvedValueOnce({ text: makeSummaryJson('Updated alert after comment.'), model: 'gemini-4-hydrogen' });

      // Create ticket (emits TICKET_CREATED -> marks summary stale)
      const ticketRes = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          title: 'System lag during work',
          description: 'System lags periodically while multitasking.',
          category: 'Technical',
          priority: 'high',
        });
      const ticketId = ticketRes.body.data._id;
      await waitForAsyncEvents();

      // First visit generates summary
      const firstRes = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);

      expect(firstRes.status).toBe(200);
      expect(firstRes.body.data.cached).toBe(false);
      expect(firstRes.body.data.summary.sections.map((s) => s.key)).toEqual([
        'needs_attention',
        'overall_workload',
      ]);
      const firstTimestamp = firstRes.body.data.generatedAt;
      expect(spy).toHaveBeenCalledTimes(1);

      // Ensure no customer email or name PII leaked in dashboard prompt
      const promptInput = spy.mock.calls[0][0].input;
      expect(promptInput).not.toContain('vishal-secret-pii@example.com');
      expect(promptInput).not.toContain('Vishal Customer');

      // Second visit reuses cache (NO extra Gemini call)
      const secondRes = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);

      expect(secondRes.status).toBe(200);
      expect(secondRes.body.data.cached).toBe(true);
      expect(secondRes.body.data.generatedAt).toBe(firstTimestamp);
      expect(spy).toHaveBeenCalledTimes(1);

      // Adding a comment marks summary stale (does NOT call Gemini immediately)
      await request(app)
        .post(`/api/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${user.token}`)
        .send({ message: 'It happens again every 15 minutes.' });
      await waitForAsyncEvents();
      expect(spy).toHaveBeenCalledTimes(1);

      const staleDoc = await AiSummary.findOne({ key: 'admin-dashboard' });
      expect(staleDoc.isStale).toBe(true);

      // Next visit regenerates summary
      const thirdRes = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);

      expect(thirdRes.status).toBe(200);
      expect(thirdRes.body.data.cached).toBe(false);
      expect(thirdRes.body.data.summary.sections[0].items[0]).toBe('Updated alert after comment.');
      expect(spy).toHaveBeenCalledTimes(2);
    });

    it('invalidates cached summary on status change, priority change, and ticket deletion', async () => {
      const user = await createUserAndToken({ name: 'User', email: 'u-inv@example.com' });
      const admin = await createUserAndToken({
        name: 'Admin',
        email: 'admin-inv@example.com',
        role: 'admin',
      });

      jest.spyOn(geminiService, 'generateText').mockResolvedValue({
        text: makeSummaryJson('Fresh summary.'),
        model: 'gemini-4-hydrogen',
      });

      const ticketRes = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          title: 'VPN disconnects frequently',
          description: 'Drops connection every hour.',
          category: 'Technical',
        });
      const ticketId = ticketRes.body.data._id;
      await waitForAsyncEvents();

      // Generate initial fresh summary
      await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);
      expect((await AiSummary.findOne({ key: 'admin-dashboard' })).isStale).toBe(false);

      // Priority change -> stale
      await request(app)
        .patch(`/api/tickets/${ticketId}/priority`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ priority: 'urgent' });
      await waitForAsyncEvents();
      expect((await AiSummary.findOne({ key: 'admin-dashboard' })).isStale).toBe(true);

      // Regenerate -> fresh
      await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);
      expect((await AiSummary.findOne({ key: 'admin-dashboard' })).isStale).toBe(false);

      // Status change -> stale
      await request(app)
        .patch(`/api/tickets/${ticketId}/status`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ status: 'resolved' });
      await waitForAsyncEvents();
      expect((await AiSummary.findOne({ key: 'admin-dashboard' })).isStale).toBe(true);

      // Regenerate -> fresh
      await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);
      expect((await AiSummary.findOne({ key: 'admin-dashboard' })).isStale).toBe(false);

      // Delete ticket -> stale
      await request(app)
        .delete(`/api/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${admin.token}`);
      await waitForAsyncEvents();
      expect((await AiSummary.findOne({ key: 'admin-dashboard' })).isStale).toBe(true);
    });

    it('deduplicates concurrent dashboard summary requests from multiple admins', async () => {
      const user = await createUserAndToken({ name: 'User', email: 'u-conc@example.com' });
      const admin1 = await createUserAndToken({
        name: 'Admin 1',
        email: 'admin1@example.com',
        role: 'admin',
      });
      const admin2 = await createUserAndToken({
        name: 'Admin 2',
        email: 'admin2@example.com',
        role: 'admin',
      });

      await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          title: 'Concurrent test ticket',
          description: 'Testing simultaneous admin requests.',
          category: 'General',
        });
      await waitForAsyncEvents();

      const spy = jest.spyOn(geminiService, 'generateText').mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  text: makeSummaryJson('Single shared generation.'),
                  model: 'gemini-4-hydrogen',
                }),
              100
            )
          )
      );

      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/ai/dashboard-summary')
          .set('Authorization', `Bearer ${admin1.token}`),
        request(app)
          .post('/api/ai/dashboard-summary')
          .set('Authorization', `Bearer ${admin2.token}`),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(res1.body.data.summary.sections[0].items[0]).toBe('Single shared generation.');
      expect(res2.body.data.summary.sections[0].items[0]).toBe('Single shared generation.');
    });

    it('preserves previous summary on refresh failure and errors cleanly on first-time failure', async () => {
      const user = await createUserAndToken({ name: 'User', email: 'u-fail@example.com' });
      const admin = await createUserAndToken({
        name: 'Admin',
        email: 'admin-fail@example.com',
        role: 'admin',
      });

      await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          title: 'Failure handling ticket',
          description: 'Testing fallback behavior.',
          category: 'Technical',
        });
      await waitForAsyncEvents();

      const spy = jest
        .spyOn(geminiService, 'generateText')
        .mockRejectedValueOnce(new ApiError(429, 'AI service quota or rate limit exceeded.'));

      // First-time failure returns error status
      const firstFail = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(firstFail.status).toBe(429);

      // Next load succeeds and saves summary
      spy.mockResolvedValueOnce({
        text: makeSummaryJson('Recovered summary.'),
        model: 'gemini-4-hydrogen',
      });
      const okRes = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(okRes.status).toBe(200);
      const savedTimestamp = okRes.body.data.generatedAt;

      // Invalidate with a priority update, then fail regeneration
      const ticket = await Ticket.findOne({});
      await request(app)
        .patch(`/api/tickets/${ticket._id}/priority`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ priority: 'urgent' });
      await waitForAsyncEvents();

      spy.mockRejectedValueOnce(new ApiError(502, 'The AI service is temporarily unavailable.'));
      const refreshFail = await request(app)
        .post('/api/ai/dashboard-summary')
        .set('Authorization', `Bearer ${admin.token}`);

      expect(refreshFail.status).toBe(200);
      expect(refreshFail.body.data.summary.sections[0].items[0]).toBe('Recovered summary.');
      expect(refreshFail.body.data.generatedAt).toBe(savedTimestamp);
      expect(refreshFail.body.data.refreshError).toContain('temporarily unavailable');
      expect(refreshFail.body.data.isStale).toBe(true);
    });
  });

  describe('AI Reply Assistant', () => {
    it('loads ticket context from DB, excludes email PII, returns draft reply, and never posts a comment', async () => {
      const user = await createUserAndToken({
        name: 'Vishal Patel',
        email: 'vishal-private@example.com',
      });
      const admin = await createUserAndToken({
        name: 'Support Admin',
        email: 'admin-reply@example.com',
        role: 'admin',
      });

      const ticketRes = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          title: 'I am facing lag issues in my system.',
          description: 'My system is getting lagged in between work, kindly do some needful.',
          category: 'Technical',
          priority: 'high',
        });
      const ticketId = ticketRes.body.data._id;

      await request(app)
        .post(`/api/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ message: 'Hi Vishal, we fixed the lag issue, please check and confirm.' });

      await request(app)
        .post(`/api/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${user.token}`)
        .send({ message: 'Thanks, the issue has been fixed.' });

      const spy = jest.spyOn(geminiService, 'generateText').mockResolvedValueOnce({
        text: '"Glad to hear that the issue has been resolved! Please feel free to reach out anytime."',
        model: 'gemini-4-hydrogen',
      });

      const commentCountBefore = await Comment.countDocuments({ ticket: ticketId });

      const res = await request(app)
        .post(`/api/ai/tickets/${ticketId}/suggest-reply`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ title: 'Spoofed title from frontend should be ignored' });

      expect(res.status).toBe(200);
      expect(res.body.data.reply).toBe(
        'Glad to hear that the issue has been resolved! Please feel free to reach out anytime.'
      );

      // Must NOT auto-create a comment
      expect(await Comment.countDocuments({ ticket: ticketId })).toBe(commentCountBefore);

      // Prompt uses DB data, not spoofed body, and omits customer email
      const promptInput = spy.mock.calls[0][0].input;
      expect(promptInput).toContain('I am facing lag issues in my system.');
      expect(promptInput).toContain('Thanks, the issue has been fixed.');
      expect(promptInput).not.toContain('Spoofed title');
      expect(promptInput).not.toContain('vishal-private@example.com');
    });
  });
});
