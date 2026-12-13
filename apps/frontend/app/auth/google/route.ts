import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_OAUTH_VERIFIER_COOKIE,
  googleOAuthVerifierCookieOptions,
} from '@/lib/auth-cookie';

/**
 * Initiates the Google OAuth 2.0 flow bound to the current browser via PKCE.
 * Stores the raw `code_verifier` in a short-lived HttpOnly cookie and redirects
 * to the backend sending only the SHA-256 `code_challenge`.
 *
 * @param request - Incoming Next.js request, optionally carrying `return_to`.
 * @returns Redirect response to the backend Google OAuth start endpoint.
 */
export function GET(request: NextRequest) {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
  const backendAuthUrl = new URL(`${apiBase.replace(/\/$/, '')}/auth/google`);
  backendAuthUrl.searchParams.set('code_challenge', codeChallenge);

  const { searchParams } = new URL(request.url);
  const returnTo = searchParams.get('return_to');
  if (returnTo) {
    backendAuthUrl.searchParams.set('return_to', returnTo);
  }

  const response = NextResponse.redirect(backendAuthUrl);
  response.cookies.set(
    GOOGLE_OAUTH_VERIFIER_COOKIE,
    codeVerifier,
    googleOAuthVerifierCookieOptions,
  );

  return response;
}
