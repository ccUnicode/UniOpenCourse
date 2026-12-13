import Link from 'next/link';
import Image from 'next/image';
import GlobalSearcher from './global-searcher';
import { Suspense } from 'react';
import { cookies } from 'next/headers';
import HeaderMenu from './header-menu';
import { verifyAccessToken } from '@/lib/jwt';

export default async function Header() {
  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;
  let role: string | null = null;
  if (token) {
    try {
      role = (await verifyAccessToken(token)).role;
    } catch {
      // Expired or invalid cookies must not expose authenticated navigation.
    }
  }
  const authenticated = role !== null;
  return (
    <header className="sticky top-0 z-50 flex h-18 items-center justify-between gap-4 bg-header-bg px-4 sm:px-6 xl:px-9 text-primary">
      <Link href={authenticated ? '/dashboard' : '/'} className="shrink-0">
        <div className="flex items-center">
          <figure className="rounded-lg bg-white p-2">
            <Image
              className="mb-[-3px]"
              src="/logo.png"
              height={32}
              width={32}
              alt="Logo de Uni Open Course Ware"
            />
          </figure>
          <span className="ml-4 text-2xl font-bold hidden 2xl:block">
            UniOpenCourseWare
          </span>
        </div>
      </Link>
      <div className="hidden sm:block flex-1 min-w-0 max-w-md">
        <Suspense fallback={null}>
          <GlobalSearcher />
        </Suspense>
      </div>

      <HeaderMenu access_token={authenticated} isAdmin={role === 'ADMIN'} />
    </header>
  );
}
