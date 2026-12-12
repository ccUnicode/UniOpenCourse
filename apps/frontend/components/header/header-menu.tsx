'use client';
import * as Dialog from '@radix-ui/react-dialog';
import Navigation from './navigation';
import { useState } from 'react';
import MobileMenu from './mobile-menu';
export default function HeaderMenu({
  access_token,
  isAdmin,
}: {
  access_token: boolean;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav aria-label="Navegación principal" className="hidden xl:block shrink-0">
        <Navigation access_token={access_token} isAdmin={isAdmin} />
      </nav>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button
            aria-label="Abrir menú de navegación"
            className="xl:hidden text-xl cursor-pointer"
          >
            ☰
          </button>
        </Dialog.Trigger>
        <MobileMenu access_token={access_token} isAdmin={isAdmin} setOpen={setOpen} />
      </Dialog.Root>
    </>
  );
}
