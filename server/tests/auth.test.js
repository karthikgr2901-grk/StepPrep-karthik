const request = require('supertest');
const app = require('../src/app');

describe('Auth and user profile flow', () => {
  const userPayload = {
    name: 'Aarav Sharma',
    email: 'aarav@example.com',
    password: 'password123',
  };

  it('registers, authenticates via cookies, refreshes, updates profile, changes password, and deletes account', async () => {
    const agent = request.agent(app);

    // Register
    const regRes = await agent.post('/api/v1/auth/register').send(userPayload);
    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.user.email).toBe('aarav@example.com');
    expect(regRes.body.data.user.passwordHash).toBeUndefined();

    // Duplicate email rejected with 409
    const dupRes = await request(app).post('/api/v1/auth/register').send(userPayload);
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.success).toBe(false);

    // Me endpoint works with cookie
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.name).toBe('Aarav Sharma');

    // Refresh token rotation
    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.user.email).toBe('aarav@example.com');

    // Update profile & onboarding
    const patchRes = await agent.patch('/api/v1/users/me').send({
      gradeOrCourse: 'Grade 12 Science',
      goal: 'Score 92 percent in finals',
      sessionLength: 45,
      onboardingCompleted: true,
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.gradeOrCourse).toBe('Grade 12 Science');
    expect(patchRes.body.data.user.onboardingCompleted).toBe(true);

    // Change password
    const pwdRes = await agent.patch('/api/v1/auth/password').send({
      currentPassword: 'password123',
      newPassword: 'newpassword456',
    });
    expect(pwdRes.status).toBe(200);

    // Logout and log back in with new password
    await agent.post('/api/v1/auth/logout');
    const afterLogoutMe = await agent.get('/api/v1/auth/me');
    expect(afterLogoutMe.status).toBe(401);

    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'aarav@example.com',
      password: 'newpassword456',
    });
    expect(loginRes.status).toBe(200);

    // Delete account
    const delRes = await agent.delete('/api/v1/auth/account').send({
      password: 'newpassword456',
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);

    const afterDeleteLogin = await agent.post('/api/v1/auth/login').send({
      email: 'aarav@example.com',
      password: 'newpassword456',
    });
    expect(afterDeleteLogin.status).toBe(401);
  });

  it('rejects invalid input with 400 status', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
