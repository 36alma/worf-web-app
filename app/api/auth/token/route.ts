import {NextRequest, NextResponse} from 'next/server';
import {jsonWithStatus} from '@/lib/server/auth';
import {refreshAccessToken} from '@/lib/server/session-refresh';

const sanitizeRedirectPath = (path: string | null, fallback: string) => {
  if (!path || !path.startsWith('/')) {
    return fallback;
  }

  if (path.startsWith('//')) {
    return fallback;
  }

  return path;
};

// The reason a refresh was refused, from whichever field the upstream used — never the tokens of a success.
const describeRefreshFailure = (data: unknown): string => {
  const body = (data ?? {}) as Record<string, unknown>;
  const reason = [body.error_description, body.error, body.message, body.detail].find((value) => typeof value === 'string');
  return typeof reason === 'string' ? reason : 'no reason given';
};

export async function POST() {
  const {status, data} = await refreshAccessToken();
  // One line per refresh, so the proxy's "No access token" lines can be told apart: refreshed, or refused.
  if (status >= 200 && status < 300) {
    console.info(`[Auth] Session refreshed (${status})`);
  } else {
    console.warn(`[Auth] Session refresh refused (${status}): ${describeRefreshFailure(data)}`);
  }
  return jsonWithStatus(data, status);
}

export async function GET(request: NextRequest) {
  const requestedFallback = request.nextUrl.searchParams.get('fallback');
  const fallbackPath = sanitizeRedirectPath(requestedFallback, '/hu/auth/login');
  const requestedRedirect = request.nextUrl.searchParams.get('redirect');
  const redirectPath = sanitizeRedirectPath(requestedRedirect, fallbackPath);

  const {status, data} = await refreshAccessToken();
  const tokens = data as {access_token?: string};
  const target = status >= 200 && status < 300 && tokens.access_token ? redirectPath : fallbackPath;

  return NextResponse.redirect(new URL(target, request.nextUrl.origin));
}
