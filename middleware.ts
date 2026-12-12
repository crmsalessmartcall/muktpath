import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const SETUP_PATH = '/dashboard/setup';

function redirectTo(request: NextRequest, source: NextResponse, pathname: string, search = '') {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = search;
  const response = NextResponse.redirect(url);
  source.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = pathname.startsWith('/dashboard') || pathname.startsWith('/admin');
  const isAuthPage = pathname === '/login' || pathname === '/signup';

  if (!user) {
    if (isProtected) {
      return redirectTo(request, response, '/login', `?next=${encodeURIComponent(pathname)}`);
    }
    return response;
  }

  if (isAuthPage) {
    return redirectTo(request, response, '/dashboard');
  }

  if (isProtected) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, username, phone')
      .eq('id', user.id)
      .maybeSingle();

    if (pathname.startsWith('/admin') && profile?.role !== 'super_admin') {
      return redirectTo(request, response, '/dashboard');
    }

    const setupIncomplete = !profile?.username || !profile?.phone;
    if (setupIncomplete && pathname !== SETUP_PATH) {
      return redirectTo(request, response, SETUP_PATH);
    }
    if (!setupIncomplete && pathname === SETUP_PATH) {
      return redirectTo(request, response, '/dashboard');
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/admin/:path*',
    '/login',
    '/signup',
  ],
};
