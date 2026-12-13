/** Name of the HttpOnly session cookie storing the signed JWT. */
export const ACCESS_TOKEN_COOKIE = 'access_token';

/** Lifetime of the session cookie in seconds (24 hours). */
export const COOKIE_MAX_AGE = 60 * 60 * 24;

/** Name of the short-lived HttpOnly cookie storing the PKCE `code_verifier`. */
export const GOOGLE_OAUTH_VERIFIER_COOKIE = 'google_oauth_verifier';

/** Lifetime of the temporary Google OAuth PKCE cookie in seconds (5 minutes). */
export const GOOGLE_OAUTH_COOKIE_MAX_AGE = 60 * 5;

/** Cookie attributes applied when persisting the `access_token` session cookie. */
export const accessTokenCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: COOKIE_MAX_AGE,
};

/** Cookie attributes applied when binding a Google OAuth flow to the browser. */
export const googleOAuthVerifierCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/auth/google/callback',
  maxAge: GOOGLE_OAUTH_COOKIE_MAX_AGE,
};
