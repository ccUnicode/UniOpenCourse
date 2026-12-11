'use client';

import Link from 'next/link';
import LogoutButton from '../logout-button';
import { usePathname } from 'next/navigation';
export default function Navigation({
  access_token,
  isAdmin,
  onNavigate,
}: {
  access_token: boolean;
  isAdmin: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const inAdminPanel = pathname.startsWith('/admin/') && pathname !== '/admin/login';
  return (
    <ul className="flex flex-col xl:flex-row w-full items-center justify-between gap-2 xl:gap-4 text-sm font-semibold">
      <li className="h-15 flex items-center">
        <Link
          onClick={() => {
            onNavigate?.();
          }}
          href={access_token ? '/dashboard' : '/'}
        >
          Home
        </Link>
      </li>
      <li className="h-15 flex items-center">
        <Link
          onClick={() => {
            onNavigate?.();
          }}
          href="/cursos"
        >
          Cursos
        </Link>
      </li>

      {access_token && isAdmin && (
        <li className="flex items-center">
          <Link
            href={inAdminPanel ? '/dashboard' : '/admin/cursos'}
            onClick={() => onNavigate?.()}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-button-border/50 px-3 py-2 text-center text-button-border hover:bg-white/5 transition-colors"
          >
            {inAdminPanel
              ? 'Volver a la vista inicial'
              : 'Ir al dashboard administrativo'}
          </Link>
        </li>
      )}

      {access_token ? (
        <li className="flex items-center">
          <LogoutButton message="Cerrar Sesión" />
        </li>
      ) : (
        <li className="h-15 flex items-center">
          <Link
            onClick={() => {
              onNavigate?.();
            }}
            href="/login"
          >
            <button className="h-8 cursor-pointer rounded-full bg-accent px-6">
              Iniciar Sesión
            </button>
          </Link>
        </li>
      )}
    </ul>
  );
}
