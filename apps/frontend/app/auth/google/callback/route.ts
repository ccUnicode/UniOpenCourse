import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  GOOGLE_OAUTH_VERIFIER_COOKIE,
  accessTokenCookieOptions,
  googleOAuthVerifierCookieOptions,
} from '@/lib/auth-cookie';
import { verifyAccessToken } from '@/lib/jwt';
import { forwardBackendRequest } from '@/services/backend.service';

/**
 * Expires the temporary PKCE verifier cookie on the outgoing response.
 *
 * @param response - Outgoing redirect response.
 * @returns The same response with the verifier cookie cleared.
 */
function clearVerifierCookie(response: NextResponse) {
  response.cookies.set(GOOGLE_OAUTH_VERIFIER_COOKIE, '', {
    ...googleOAuthVerifierCookieOptions,
    maxAge: 0,
  });
  return response;
}

/**
 * Next.js route handler that processes the Google OAuth return from the backend.
 * Redeems the single-use code server-to-server using the `code_verifier` cookie
 * bound to the initiating browser, verifies the resulting JWT, and sets the
 * HttpOnly `access_token` session cookie.
 *
 * @param request - Incoming callback request containing `code` and optional `return_to`.
 * @returns Redirect response to the target panel or `/login` on failure.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const codeVerifier = request.cookies.get(GOOGLE_OAUTH_VERIFIER_COOKIE)?.value;

  if (error || !code || !codeVerifier) {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=google_auth_failed', request.url),
      ),
    );
  }

  let accessToken: string | undefined;
  try {
    const exchangeResponse = await forwardBackendRequest('auth/google/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: codeVerifier }),
    });

    if (!exchangeResponse.ok) {
      return clearVerifierCookie(
        NextResponse.redirect(
          new URL('/login?error=invalid_token', request.url),
        ),
      );
    }

    const data = (await exchangeResponse.json()) as { access_token?: string };
    accessToken = data.access_token;
  } catch {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=google_auth_failed', request.url),
      ),
    );
  }

  if (!accessToken) {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=invalid_token', request.url),
      ),
    );
  }

  try {
    const payload = await verifyAccessToken(accessToken);

    const returnTo = searchParams.get('return_to');
    const isValidRelative =
      returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//');

    const targetPath = isValidRelative
      ? returnTo
      : payload.role === 'ADMIN'
        ? '/admin/cursos'
        : '/dashboard';

    const response = NextResponse.redirect(new URL(targetPath, request.url));
    response.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, accessTokenCookieOptions);

    return clearVerifierCookie(response);
  } catch {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=invalid_token', request.url),
      ),
    );
  }
}
