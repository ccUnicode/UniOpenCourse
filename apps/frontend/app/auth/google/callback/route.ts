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
 * Resolves the canonical frontend origin from `NEXT_PUBLIC_APP_URL` when valid,
 * falling back to the incoming request URL origin.
 *
 * @param requestUrl - Full incoming request URL.
 * @returns Canonical frontend origin (`protocol://host[:port]`).
 */
function resolveFrontendOrigin(requestUrl: string): string {
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredAppUrl) {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // Ignore malformed NEXT_PUBLIC_APP_URL and fall back to request origin
    }
  }
  return new URL(requestUrl).origin;
}

/**
 * Builds the post-authentication redirect URL while preventing open redirects.
 * Ensures `returnTo` is a relative internal path and that the final parsed `URL`
 * preserves the canonical frontend origin; falls back to `defaultPath` otherwise.
 *
 * @param returnTo - Raw `return_to` query parameter value.
 * @param defaultPath - Role-based fallback internal path.
 * @param frontendOrigin - Canonical frontend origin.
 * @returns Validated same-origin `URL` target.
 */
function resolveRedirectUrl(
  returnTo: string | null,
  defaultPath: string,
  frontendOrigin: string,
): URL {
  const fallbackUrl = new URL(defaultPath, frontendOrigin);

  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return fallbackUrl;
  }

  try {
    const candidateUrl = new URL(returnTo, frontendOrigin);
    if (candidateUrl.origin !== fallbackUrl.origin) {
      return fallbackUrl;
    }
    return candidateUrl;
  } catch {
    return fallbackUrl;
  }
}

/**
 * Next.js route handler that processes the Google OAuth return from the backend.
 * Redeems the single-use code server-to-server using the `code_verifier` cookie
 * bound to the initiating browser, verifies the resulting JWT, sets the
 * HttpOnly `access_token` session cookie, and redirects to a validated same-origin URL.
 *
 * @param request - Incoming callback request containing `code` and optional `return_to`.
 * @returns Redirect response to the target panel or `/login` on failure.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const frontendOrigin = resolveFrontendOrigin(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const codeVerifier = request.cookies.get(GOOGLE_OAUTH_VERIFIER_COOKIE)?.value;

  if (error || !code || !codeVerifier) {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=google_auth_failed', frontendOrigin),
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
          new URL('/login?error=invalid_token', frontendOrigin),
        ),
      );
    }

    const data = (await exchangeResponse.json()) as { access_token?: string };
    accessToken = data.access_token;
  } catch {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=google_auth_failed', frontendOrigin),
      ),
    );
  }

  if (!accessToken) {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=invalid_token', frontendOrigin),
      ),
    );
  }

  try {
    const payload = await verifyAccessToken(accessToken);
    const defaultPath = payload.role === 'ADMIN' ? '/admin/cursos' : '/dashboard';
    const targetUrl = resolveRedirectUrl(
      searchParams.get('return_to'),
      defaultPath,
      frontendOrigin,
    );

    const response = NextResponse.redirect(targetUrl);
    response.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, accessTokenCookieOptions);

    return clearVerifierCookie(response);
  } catch {
    return clearVerifierCookie(
      NextResponse.redirect(
        new URL('/login?error=invalid_token', frontendOrigin),
      ),
    );
  }
}
