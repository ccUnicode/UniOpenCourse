import {
  BadRequestException,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { randomBytes, timingSafeEqual } from 'crypto';
import type { CookieOptions, Request, Response } from 'express';

/** Cookie name storing the anti-CSRF `state` parameter during Google OAuth. */
export const GOOGLE_OAUTH_STATE_COOKIE = 'google_oauth_state';

/** Cookie name storing the initiating browser's PKCE `code_challenge`. */
export const GOOGLE_OAUTH_CHALLENGE_COOKIE = 'google_oauth_challenge';

/** Cookie name storing an optional post-login internal `return_to` path. */
export const GOOGLE_OAUTH_RETURN_TO_COOKIE = 'google_oauth_return_to';

const OAUTH_COOKIE_MAX_AGE_MS = 5 * 60 * 1000;
const PKCE_CHALLENGE_REGEX = /^[A-Za-z0-9_-]{43,128}$/;
const MAX_RETURN_TO_LENGTH = 512;

/** Express request augmented with validated Google OAuth handshake context. */
export interface GoogleOAuthRequest extends Request {
  oauthState?: string;
  oauthCodeChallenge?: string;
  oauthReturnTo?: string;
}

function getOAuthCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/auth/google/callback',
  };
}

function readCookie(req: Request, name: string): string {
  const fromParser = (req.cookies as Record<string, unknown> | undefined)?.[name];
  if (typeof fromParser === 'string') {
    return fromParser;
  }

  const rawHeader = req.headers?.cookie;
  if (!rawHeader) {
    return '';
  }

  for (const part of rawHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIndex + 1).trim());
      } catch {
        return '';
      }
    }
  }

  return '';
}

function safeEqualStrings(a: string, b: string): boolean {
  if (!a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Authentication guard for Google OAuth 2.0 routes.
 * Generates and binds CSRF `state` + browser PKCE `code_challenge` cookies on start,
 * validates `state` in constant time on callback, and normalizes auth errors.
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  override canActivate(context: ExecutionContext) {
    const http = context.switchToHttp();
    const req = http.getRequest<GoogleOAuthRequest>();
    const res = http.getResponse<Response>();
    const isCallback =
      context.getHandler().name === 'googleAuthCallback' ||
      req.path?.endsWith('/callback');

    const baseCookieOptions = getOAuthCookieBaseOptions();

    if (!isCallback) {
      const codeChallenge =
        typeof req.query?.code_challenge === 'string' ? req.query.code_challenge : '';

      if (!PKCE_CHALLENGE_REGEX.test(codeChallenge)) {
        throw new BadRequestException('Parámetro code_challenge inválido o ausente');
      }

      const state = randomBytes(32).toString('base64url');
      const cookieOptions: CookieOptions = {
        ...baseCookieOptions,
        maxAge: OAUTH_COOKIE_MAX_AGE_MS,
      };

      res.cookie(GOOGLE_OAUTH_STATE_COOKIE, state, cookieOptions);
      res.cookie(GOOGLE_OAUTH_CHALLENGE_COOKIE, codeChallenge, cookieOptions);

      const returnTo =
        typeof req.query?.return_to === 'string' ? req.query.return_to : '';
      if (returnTo && returnTo.length <= MAX_RETURN_TO_LENGTH) {
        res.cookie(GOOGLE_OAUTH_RETURN_TO_COOKIE, returnTo, cookieOptions);
      } else {
        res.clearCookie(GOOGLE_OAUTH_RETURN_TO_COOKIE, baseCookieOptions);
      }

      req.oauthState = state;
      return super.canActivate(context);
    }

    const cookieState = readCookie(req, GOOGLE_OAUTH_STATE_COOKIE);
    const cookieChallenge = readCookie(req, GOOGLE_OAUTH_CHALLENGE_COOKIE);
    const cookieReturnTo = readCookie(req, GOOGLE_OAUTH_RETURN_TO_COOKIE);

    res.clearCookie(GOOGLE_OAUTH_STATE_COOKIE, baseCookieOptions);
    res.clearCookie(GOOGLE_OAUTH_CHALLENGE_COOKIE, baseCookieOptions);
    res.clearCookie(GOOGLE_OAUTH_RETURN_TO_COOKIE, baseCookieOptions);

    const queryState = typeof req.query?.state === 'string' ? req.query.state : '';

    if (
      !safeEqualStrings(queryState, cookieState) ||
      !PKCE_CHALLENGE_REGEX.test(cookieChallenge)
    ) {
      throw new UnauthorizedException('Estado OAuth inválido o expirado');
    }

    req.oauthCodeChallenge = cookieChallenge;
    if (cookieReturnTo && cookieReturnTo.length <= MAX_RETURN_TO_LENGTH) {
      req.oauthReturnTo = cookieReturnTo;
    }

    return super.canActivate(context);
  }

  override getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<GoogleOAuthRequest>();
    if (req.oauthState) {
      return { session: false, state: req.oauthState };
    }
    return { session: false };
  }

  override handleRequest<TUser = unknown>(err: unknown, user: TUser): TUser {
    if (err || !user) {
      throw (
        (err as Error) || new UnauthorizedException('No se pudo autenticar con Google')
      );
    }
    return user;
  }
}
