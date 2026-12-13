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
  oauthFailed?: boolean;
}

/**
 * Builds the shared cookie attributes for temporary Google OAuth handshake cookies.
 *
 * @returns Express cookie options scoped to the backend callback path.
 */
function getOAuthCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/auth/google/callback',
  };
}

/**
 * Reads a named cookie from `cookie-parser` output or falls back to the raw `Cookie` header.
 *
 * @param req - Incoming Express request.
 * @param name - Cookie name to extract.
 * @returns Decoded cookie value or an empty string when absent.
 */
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

/**
 * Compares two non-empty UTF-8 strings in constant time.
 *
 * @param a - First string to compare.
 * @param b - Second string to compare.
 * @returns `true` only when both strings are non-empty and identical.
 */
function safeEqualStrings(a: string, b: string): boolean {
  if (!a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Determines whether the current execution targets the Google OAuth callback route.
 *
 * @param context - NestJS execution context.
 * @param req - Express request instance.
 * @returns `true` when handling `/auth/google/callback`.
 */
function isCallbackExecution(context: ExecutionContext, req: Request): boolean {
  return (
    context.getHandler().name === 'googleAuthCallback' ||
    Boolean(req.path?.endsWith('/callback'))
  );
}

/**
 * Authentication guard for Google OAuth 2.0 routes.
 * Generates and binds CSRF `state` + browser PKCE `code_challenge` cookies on start,
 * validates `state` in constant time on callback, and flags cancellations or OAuth
 * failures on the callback so the controller can redirect cleanly to `/login`.
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<GoogleOAuthRequest>();
    const res = http.getResponse<Response>();
    const isCallback = isCallbackExecution(context, req);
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
      return (await super.canActivate(context)) as boolean;
    }

    const cookieState = readCookie(req, GOOGLE_OAUTH_STATE_COOKIE);
    const cookieChallenge = readCookie(req, GOOGLE_OAUTH_CHALLENGE_COOKIE);
    const cookieReturnTo = readCookie(req, GOOGLE_OAUTH_RETURN_TO_COOKIE);

    res.clearCookie(GOOGLE_OAUTH_STATE_COOKIE, baseCookieOptions);
    res.clearCookie(GOOGLE_OAUTH_CHALLENGE_COOKIE, baseCookieOptions);
    res.clearCookie(GOOGLE_OAUTH_RETURN_TO_COOKIE, baseCookieOptions);

    const oauthError = typeof req.query?.error === 'string' ? req.query.error : '';
    const googleCode = typeof req.query?.code === 'string' ? req.query.code : '';
    const queryState = typeof req.query?.state === 'string' ? req.query.state : '';

    if (
      oauthError ||
      !googleCode ||
      !safeEqualStrings(queryState, cookieState) ||
      !PKCE_CHALLENGE_REGEX.test(cookieChallenge)
    ) {
      req.oauthFailed = true;
      return true;
    }

    req.oauthCodeChallenge = cookieChallenge;
    if (cookieReturnTo && cookieReturnTo.length <= MAX_RETURN_TO_LENGTH) {
      req.oauthReturnTo = cookieReturnTo;
    }

    try {
      await super.canActivate(context);
    } catch {
      req.oauthFailed = true;
    }

    return true;
  }

  override getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<GoogleOAuthRequest>();
    if (req.oauthState) {
      return { session: false, state: req.oauthState };
    }
    return { session: false };
  }

  override handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser,
    _info: unknown,
    context: ExecutionContext,
  ): TUser {
    const req = context.switchToHttp().getRequest<GoogleOAuthRequest>();
    if (err || !user) {
      if (isCallbackExecution(context, req)) {
        req.oauthFailed = true;
        return undefined as TUser;
      }
      throw (
        (err as Error) || new UnauthorizedException('No se pudo autenticar con Google')
      );
    }
    return user;
  }
}
