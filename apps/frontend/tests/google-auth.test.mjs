import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { SignJWT } from 'jose';
import { createModules } from './load-module.mjs';

const req = createRequire(import.meta.url);
const { NextRequest } = req('next/server');

const TEST_SECRET = 'test-jwt-secret-key-32-chars-long!';
const TEST_VERIFIER = 'browser-pkce-verifier-with-at-least-43-characters-123';

/** Generates a signed JWT token for testing */
async function generateToken(payload, secret = TEST_SECRET, expiresIn = '1h') {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

function buildCallbackRequest(url, verifier = TEST_VERIFIER) {
  const headers = verifier
    ? { cookie: `google_oauth_verifier=${verifier}` }
    : undefined;
  return new NextRequest(url, headers ? { headers } : undefined);
}

test('getGoogleAuthUrl points to the internal browser-binding initiation route', () => {
  const state = createModules();
  const auth = state.load('services/auth.service');
  assert.equal(auth.getGoogleAuthUrl(), '/auth/google');
  assert.equal(auth.getGoogleAuthUrl('/cursos'), '/auth/google?return_to=%2Fcursos');
});

test('GET /auth/google stores HttpOnly PKCE verifier cookie and redirects to backend with SHA-256 code_challenge', () => {
  const state = createModules({
    server: true,
    env: { NEXT_PUBLIC_API_URL: 'https://api.uniopencourse.test' },
  });
  const startRoute = state.load('app/auth/google/route');

  const request = new NextRequest('http://localhost:3000/auth/google?return_to=/cursos');
  const response = startRoute.GET(request);

  assert.equal(response.status, 307);

  const verifierCookie = response.cookies.get('google_oauth_verifier');
  assert.ok(verifierCookie, 'Debe emitir cookie HttpOnly google_oauth_verifier');
  assert.equal(verifierCookie.httpOnly, true);
  assert.equal(verifierCookie.sameSite, 'lax');
  assert.equal(verifierCookie.path, '/auth/google/callback');
  assert.ok(verifierCookie.value.length >= 43);

  const expectedChallenge = createHash('sha256')
    .update(verifierCookie.value)
    .digest('base64url');
  const location = new URL(response.headers.get('location'));
  assert.equal(location.origin, 'https://api.uniopencourse.test');
  assert.equal(location.pathname, '/auth/google');
  assert.equal(location.searchParams.get('code_challenge'), expectedChallenge);
  assert.equal(location.searchParams.get('return_to'), '/cursos');
});

test('GET /auth/google falls back to localhost:3001 when NEXT_PUBLIC_API_URL is empty', () => {
  const state = createModules({
    server: true,
    env: { NEXT_PUBLIC_API_URL: '' },
  });
  const startRoute = state.load('app/auth/google/route');

  const response = startRoute.GET(new NextRequest('http://localhost:3000/auth/google'));
  const location = new URL(response.headers.get('location'));
  assert.equal(location.origin, 'http://localhost:3001');
  assert.equal(location.pathname, '/auth/google');
});

test('callback redirects to login with google_auth_failed when error is present', async () => {
  const state = createModules({ server: true, env: { JWT_SECRET: TEST_SECRET } });
  const route = state.load('app/auth/google/callback/route');

  const request = buildCallbackRequest(
    'http://localhost:3000/auth/google/callback?error=access_denied',
  );
  const response = await route.GET(request);

  assert.equal(response.status, 307);
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/login?error=google_auth_failed',
  );
  assert.equal(response.cookies.get('access_token'), undefined);
  assert.equal(state.calls.length, 0);
});

test('callback redirects to login with google_auth_failed when code or browser verifier cookie is missing', async () => {
  const state = createModules({ server: true, env: { JWT_SECRET: TEST_SECRET } });
  const route = state.load('app/auth/google/callback/route');

  const missingCode = await route.GET(
    buildCallbackRequest('http://localhost:3000/auth/google/callback'),
  );
  assert.equal(
    missingCode.headers.get('location'),
    'http://localhost:3000/login?error=google_auth_failed',
  );

  const differentBrowser = await route.GET(
    buildCallbackRequest(
      'http://localhost:3000/auth/google/callback?code=one-time-code-1234567890',
      null,
    ),
  );
  assert.equal(
    differentBrowser.headers.get('location'),
    'http://localhost:3000/login?error=google_auth_failed',
  );
  assert.equal(differentBrowser.cookies.get('access_token'), undefined);
  assert.equal(state.calls.length, 0);
});

test('callback redirects to login with invalid_token when server-side code exchange is rejected', async () => {
  const state = createModules({
    server: true,
    env: { JWT_SECRET: TEST_SECRET },
    respond: () => Response.json({ message: 'Unauthorized' }, { status: 401 }),
  });
  const route = state.load('app/auth/google/callback/route');

  const response = await route.GET(
    buildCallbackRequest(
      'http://localhost:3000/auth/google/callback?code=expired-or-used-code-12345',
    ),
  );

  assert.equal(response.status, 307);
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/login?error=invalid_token',
  );
  assert.equal(response.cookies.get('access_token'), undefined);
});

test('callback redirects to login with invalid_token when exchanged JWT signature fails', async () => {
  const foreignToken = await generateToken(
    { sub: 1, email: 'attacker@example.test', role: 'USER' },
    'wrong-secret-key-12345678901234',
  );

  const state = createModules({
    server: true,
    env: { JWT_SECRET: TEST_SECRET },
    respond: () => Response.json({ access_token: foreignToken }),
  });
  const route = state.load('app/auth/google/callback/route');

  const request = buildCallbackRequest(
    'http://localhost:3000/auth/google/callback?code=one-time-code-1234567890',
  );
  const response = await route.GET(request);

  assert.equal(response.status, 307);
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/login?error=invalid_token',
  );
  assert.equal(response.cookies.get('access_token'), undefined);
});

test('callback redeems one-time code server-side, sets access_token cookie, clears verifier cookie, and redirects student to /dashboard', async () => {
  const token = await generateToken({
    sub: 42,
    email: 'estudiante@uni.edu.pe',
    role: 'USER',
  });

  const state = createModules({
    server: true,
    env: {
      JWT_SECRET: TEST_SECRET,
      API_URL: 'http://backend.internal:3001',
    },
    respond: () => Response.json({ access_token: token }),
  });
  const route = state.load('app/auth/google/callback/route');

  const request = buildCallbackRequest(
    'http://localhost:3000/auth/google/callback?code=single-use-code-1234567890',
  );
  const response = await route.GET(request);

  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].url, 'http://backend.internal:3001/auth/google/exchange');
  assert.equal(state.calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(state.calls[0].options.body), {
    code: 'single-use-code-1234567890',
    code_verifier: TEST_VERIFIER,
  });

  assert.equal(response.status, 307);
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/dashboard',
  );

  const cookie = response.cookies.get('access_token');
  assert.ok(cookie, 'La cookie access_token debe ser emitida');
  assert.equal(cookie.value, token);
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.sameSite, 'lax');
  assert.equal(cookie.path, '/');
  assert.equal(cookie.maxAge, 86400);

  const clearedVerifier = response.cookies.get('google_oauth_verifier');
  assert.equal(clearedVerifier?.maxAge, 0);
});

test('callback redirects admin user to /admin/cursos', async () => {
  const adminToken = await generateToken({
    sub: 1,
    email: 'admin@uniopencourse.com',
    role: 'ADMIN',
  });

  const state = createModules({
    server: true,
    env: { JWT_SECRET: TEST_SECRET },
    respond: () => Response.json({ access_token: adminToken }),
  });
  const route = state.load('app/auth/google/callback/route');

  const request = buildCallbackRequest(
    'http://localhost:3000/auth/google/callback?code=admin-single-use-code-12345',
  );
  const response = await route.GET(request);

  assert.equal(response.status, 307);
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/admin/cursos',
  );
  assert.equal(response.cookies.get('access_token')?.value, adminToken);
});

test('callback respects safe internal return_to destination', async () => {
  const token = await generateToken({
    sub: 42,
    email: 'estudiante@uni.edu.pe',
    role: 'USER',
  });

  const state = createModules({
    server: true,
    env: { JWT_SECRET: TEST_SECRET },
    respond: () => Response.json({ access_token: token }),
  });
  const route = state.load('app/auth/google/callback/route');

  const request = buildCallbackRequest(
    'http://localhost:3000/auth/google/callback?code=single-use-code-1234567890&return_to=/cursos',
  );
  const response = await route.GET(request);

  assert.equal(response.status, 307);
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/cursos',
  );
});

test('callback prevents open redirects and falls back to /dashboard safely', async () => {
  const token = await generateToken({
    sub: 42,
    email: 'estudiante@uni.edu.pe',
    role: 'USER',
  });

  const state = createModules({
    server: true,
    env: { JWT_SECRET: TEST_SECRET },
    respond: () => Response.json({ access_token: token }),
  });
  const route = state.load('app/auth/google/callback/route');

  // Open redirect attempts
  const maliciousUrls = [
    'http://localhost:3000/auth/google/callback?code=code-12345678901234567890&return_to=//evil.com',
    'http://localhost:3000/auth/google/callback?code=code-12345678901234567890&return_to=https://attacker.com',
  ];

  for (const url of maliciousUrls) {
    const request = buildCallbackRequest(url);
    const response = await route.GET(request);
    assert.equal(
      response.headers.get('location'),
      'http://localhost:3000/dashboard',
      `Should reject ${url} and redirect to /dashboard`,
    );
  }
});

test('callback falls back to role default destination when return_to changes the resolved origin', async () => {
  const studentToken = await generateToken({
    sub: 42,
    email: 'estudiante@uni.edu.pe',
    role: 'USER',
  });
  const adminToken = await generateToken({
    sub: 1,
    email: 'admin@uniopencourse.com',
    role: 'ADMIN',
  });

  const studentState = createModules({
    server: true,
    env: {
      JWT_SECRET: TEST_SECRET,
      NEXT_PUBLIC_APP_URL: 'https://app.uniopencourse.test',
    },
    respond: () => Response.json({ access_token: studentToken }),
  });
  const studentRoute = studentState.load('app/auth/google/callback/route');

  // Payloads that pass startsWith('/') && !startsWith('//') yet alter URL.origin (or fail URL parsing)
  const originChangingPayloads = [
    '/%5Cevil.com',
    '/%09/evil.com',
    '/%0A/evil.com',
    '///evil.com',
    '/%5C',
  ];

  for (const rawReturnTo of originChangingPayloads) {
    const request = buildCallbackRequest(
      `http://localhost:3000/auth/google/callback?code=code-12345678901234567890&return_to=${rawReturnTo}`,
    );
    const response = await studentRoute.GET(request);
    assert.equal(
      response.headers.get('location'),
      'https://app.uniopencourse.test/dashboard',
      `Should fall back to default student destination for return_to=${rawReturnTo}`,
    );
    assert.equal(response.cookies.get('access_token')?.value, studentToken);
  }

  const adminState = createModules({
    server: true,
    env: { JWT_SECRET: TEST_SECRET },
    respond: () => Response.json({ access_token: adminToken }),
  });
  const adminRoute = adminState.load('app/auth/google/callback/route');

  const adminResponse = await adminRoute.GET(
    buildCallbackRequest(
      'http://localhost:3000/auth/google/callback?code=code-12345678901234567890&return_to=/%5Cevil.com',
    ),
  );
  assert.equal(
    adminResponse.headers.get('location'),
    'http://localhost:3000/admin/cursos',
  );
  assert.equal(adminResponse.cookies.get('access_token')?.value, adminToken);
});
