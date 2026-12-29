import {NextRequest, NextResponse} from 'next/server';
import {defaultLocale} from '@/i18n/config';
import {jsonWithStatus} from '@/lib/server/auth';
import {resolveSameOrigin} from '@/lib/server/safe-redirect';
import {refreshAccessToken} from '@/lib/server/session-refresh';

// The reason a refresh was refused, from whichever field the upstream used — never the tokens of a success.
const describeRefreshFailure = (data: unknown): string => {
  const body = (data ?? {}) as Record<string, unknown>;
  const reason = [body.error_description, body.error, body.message, body.detail].find((value) => typeof value === 'string');
  return typeof reason === 'string' ? reason : 'no reason given';
};

export async function POST() {
  const {status, data} = await refreshAccessToken();
  // One line per refresh, so the proxy's "No access token" lines can be told apart: refreshed, or refused.
  // The tokens stay in their HttpOnly cookies: in the body, any script on the page could read them.
  if (status >= 200 && status < 300) {
    console.info(`[Auth] Session refreshed (${status})`);
    return jsonWithStatus({message: 'refreshed'}, status);
  }

  const reason = describeRefreshFailure(data);
  console.warn(`[Auth] Session refresh refused (${status}): ${reason}`);
  return jsonWithStatus({message: reason}, status);
}

export async function GET(request: NextRequest) {
  const {origin, searchParams} = request.nextUrl;
  const fallbackUrl =
    resolveSameOrigin(searchParams.get('fallback'), origin) ?? new URL(`/${defaultLocale}/auth/login`, origin);
  const redirectUrl = resolveSameOrigin(searchParams.get('redirect'), origin) ?? fallbackUrl;

  const {status, data} = await refreshAccessToken();
  const tokens = data as {access_token?: string};
  const target = status >= 200 && status < 300 && tokens.access_token ? redirectUrl : fallbackUrl;

  return NextResponse.redirect(target);
}
