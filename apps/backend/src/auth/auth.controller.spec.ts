import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { GoogleStrategy } from './strategies/google.strategy';
import type { GoogleOAuthRequest } from './guards/google-auth.guard';
import type { Response } from 'express';

describe('AuthController', () => {
  let controller: AuthController;
  let app: INestApplication<Server>;
  const mockAuthService = {
    login: jest.fn(),
    adminLogin: jest.fn(),
    register: jest.fn(),
    verifyEmail: jest.fn(),
    resendVerificationEmail: jest.fn(),
    validateGoogleUser: jest.fn(),
    createGoogleAuthCode: jest.fn(),
    exchangeGoogleAuthCode: jest.fn(),
    logout: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 600_000, limit: 5 }])],
      controllers: [AuthController],
      providers: [
        GoogleStrategy,
        { provide: AuthService, useValue: mockAuthService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('http://localhost:3000'),
            getOrThrow: jest.fn((key: string) => {
              if (key === 'GOOGLE_CALLBACK_URL') {
                return 'http://localhost:3001/auth/google/callback';
              }
              return `mock-${key.toLowerCase()}`;
            }),
          },
        },
      ],
    }).compile();
    controller = module.get<AuthController>(AuthController);
    app = module.createNestApplication<INestApplication<Server>>();
    app.use(cookieParser());
    await app.init();
  });

  beforeEach(() => jest.clearAllMocks());

  afterAll(async () => {
    await app?.close();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it.each([
    ['login', 'login'],
    ['admin/login', 'adminLogin'],
    ['register', 'register'],
    ['verify-email', 'verifyEmail'],
    ['resend-verification', 'resendVerificationEmail'],
    ['google/exchange', 'exchangeGoogleAuthCode'],
  ] as const)(
    'rejects an empty body on %s before calling the service',
    async (route, method) => {
      await request(app.getHttpServer()).post(`/auth/${route}`).send({}).expect(400);
      expect(mockAuthService[method]).not.toHaveBeenCalled();
    },
  );

  it('still accepts a username as the login identifier', async () => {
    const body = { email: 'estudiante1', password: 'example-password' };
    mockAuthService.login.mockResolvedValueOnce({ access_token: 'test-token' });

    await request(app.getHttpServer()).post('/auth/login').send(body).expect(201);
    expect(mockAuthService.login).toHaveBeenCalledWith(body);
  });

  describe('googleAuth, state validation & cancellation', () => {
    const verifier = 'browser-bound-verifier-string-with-at-least-43-characters';
    const challenge = createHash('sha256').update(verifier).digest('base64url');

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('rejects GET /auth/google when code_challenge is missing', async () => {
      await request(app.getHttpServer()).get('/auth/google').expect(400);
    });

    it('sets HttpOnly state and challenge cookies and includes state in Google redirect URL', async () => {
      const res = await request(app.getHttpServer())
        .get(`/auth/google?code_challenge=${encodeURIComponent(challenge)}`)
        .expect(302);

      const location = res.headers.location;
      expect(location).toContain('https://accounts.google.com/o/oauth2/v2/auth');

      const redirectUrl = new URL(location);
      const stateInUrl = redirectUrl.searchParams.get('state');
      expect(stateInUrl).toBeTruthy();

      const rawCookies = res.headers['set-cookie'] as string | string[] | undefined;
      const setCookies: string[] = Array.isArray(rawCookies)
        ? rawCookies
        : rawCookies
          ? [rawCookies]
          : [];
      expect(
        setCookies.some(
          (c) =>
            c.startsWith(`google_oauth_state=${stateInUrl};`) && c.includes('HttpOnly'),
        ),
      ).toBe(true);
      expect(
        setCookies.some(
          (c) =>
            c.startsWith(`google_oauth_challenge=${challenge};`) &&
            c.includes('HttpOnly'),
        ),
      ).toBe(true);
    });

    it('redirects to frontend /login?error=google_auth_failed and clears cookies when user cancels in Google', async () => {
      const startRes = await request(app.getHttpServer())
        .get(`/auth/google?code_challenge=${encodeURIComponent(challenge)}`)
        .expect(302);

      const stateInUrl = new URL(startRes.headers.location).searchParams.get('state');
      const rawStartCookies = startRes.headers['set-cookie'] as
        | string
        | string[]
        | undefined;
      const startCookies: string[] = Array.isArray(rawStartCookies)
        ? rawStartCookies
        : rawStartCookies
          ? [rawStartCookies]
          : [];
      const cookieHeader = startCookies.map((c) => c.split(';')[0]).join('; ');

      const cancelRes = await request(app.getHttpServer())
        .get(
          `/auth/google/callback?error=access_denied&state=${encodeURIComponent(stateInUrl ?? '')}`,
        )
        .set('Cookie', cookieHeader)
        .expect(302);

      expect(cancelRes.headers.location).toBe(
        'http://localhost:3000/login?error=google_auth_failed',
      );
      expect(mockAuthService.validateGoogleUser).not.toHaveBeenCalled();
      expect(mockAuthService.createGoogleAuthCode).not.toHaveBeenCalled();

      const rawCancelCookies = cancelRes.headers['set-cookie'] as
        | string
        | string[]
        | undefined;
      const cancelCookies: string[] = Array.isArray(rawCancelCookies)
        ? rawCancelCookies
        : rawCancelCookies
          ? [rawCancelCookies]
          : [];
      expect(cancelCookies.some((c) => c.startsWith('google_oauth_state=;'))).toBe(true);
      expect(cancelCookies.some((c) => c.startsWith('google_oauth_challenge=;'))).toBe(
        true,
      );
      expect(cancelCookies.some((c) => c.startsWith('access_token='))).toBe(false);
    });

    it('redirects to frontend /login?error=google_auth_failed when state is missing or does not match cookie', async () => {
      const res = await request(app.getHttpServer())
        .get('/auth/google/callback?code=google-code&state=forged-state')
        .set(
          'Cookie',
          `google_oauth_state=expected-state; google_oauth_challenge=${challenge}`,
        )
        .expect(302);

      expect(res.headers.location).toBe(
        'http://localhost:3000/login?error=google_auth_failed',
      );
      expect(mockAuthService.validateGoogleUser).not.toHaveBeenCalled();
    });

    it('redirects to frontend /login?error=google_auth_failed when Passport fails token exchange', async () => {
      jest
        .spyOn(GoogleStrategy.prototype, 'authenticate')
        .mockImplementation(function (this: { fail: (challenge?: unknown) => void }) {
          this.fail({ message: 'Failed to obtain access token' });
        });

      const res = await request(app.getHttpServer())
        .get('/auth/google/callback?code=expired-google-code&state=valid-state')
        .set(
          'Cookie',
          `google_oauth_state=valid-state; google_oauth_challenge=${challenge}`,
        )
        .expect(302);

      expect(res.headers.location).toBe(
        'http://localhost:3000/login?error=google_auth_failed',
      );
      expect(mockAuthService.validateGoogleUser).not.toHaveBeenCalled();
    });
  });

  describe('googleAuthCallback', () => {
    it('validates Google user and redirects with a single-use code instead of exposing JWT', async () => {
      const mockGoogleUser = {
        email: 'test@gmail.com',
        firstName: 'Test',
        lastName: 'User',
        accessToken: 'token-123',
      };
      const mockAuthResult = {
        access_token: 'jwt-access-token-abc',
        user: {
          user_id: 1,
          email: 'test@gmail.com',
          username: 'test',
          name: 'Test',
          last_name: 'User',
          role: 'USER',
        },
      };
      const challenge = createHash('sha256')
        .update('valid-pkce-verifier-with-43-characters-minimum-length')
        .digest('base64url');

      mockAuthService.validateGoogleUser.mockResolvedValue(mockAuthResult);
      mockAuthService.createGoogleAuthCode.mockReturnValue('one-time-code-xyz');

      const req = {
        user: mockGoogleUser,
        oauthCodeChallenge: challenge,
      } as unknown as GoogleOAuthRequest;
      const mockCookie = jest.fn();
      const mockRedirect = jest.fn();
      const res = {
        cookie: mockCookie,
        redirect: mockRedirect,
      } as unknown as Response;

      await controller.googleAuthCallback(req, res);

      expect(mockAuthService.validateGoogleUser).toHaveBeenCalledWith(mockGoogleUser);
      expect(mockAuthService.createGoogleAuthCode).toHaveBeenCalledWith(
        mockAuthResult,
        challenge,
      );
      expect(mockCookie).not.toHaveBeenCalled();
      expect(mockRedirect).toHaveBeenCalledWith(
        'http://localhost:3000/auth/google/callback?code=one-time-code-xyz',
      );
    });
  });

  describe('POST /auth/google/exchange', () => {
    it('exchanges a valid code and code_verifier for the session payload', async () => {
      const code = 'valid-one-time-authorization-code-12345';
      const verifier = 'browser-bound-verifier-string-with-at-least-43-characters';
      const expected = {
        access_token: 'jwt-session-token',
        user: { user_id: 1, email: 'test@gmail.com', role: 'USER' },
      };
      mockAuthService.exchangeGoogleAuthCode.mockReturnValueOnce(expected);

      const res = await request(app.getHttpServer())
        .post('/auth/google/exchange')
        .send({ code, code_verifier: verifier })
        .expect(201);

      expect(mockAuthService.exchangeGoogleAuthCode).toHaveBeenCalledWith(code, verifier);
      expect(res.body).toEqual(expected);
    });
  });

  describe('logout', () => {
    it('should clear access_token cookie and invoke logout service', () => {
      const expectedResponse = { message: 'Logout exitoso' };
      mockAuthService.logout.mockReturnValue(expectedResponse);

      const mockClearCookie = jest.fn();
      const res = {
        clearCookie: mockClearCookie,
      } as unknown as Response;

      const result = controller.logout(res);

      expect(mockClearCookie).toHaveBeenCalledWith(
        'access_token',
        expect.objectContaining({
          httpOnly: true,
          path: '/',
        }) as unknown as Record<string, unknown>,
      );
      expect(mockAuthService.logout).toHaveBeenCalled();
      expect(result).toEqual(expectedResponse);
    });
  });
});
