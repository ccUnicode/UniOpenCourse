'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Video,
  FileText,
  LogOut,
  Menu,
  X,
  Folder,
  Users,
  Home,
} from 'lucide-react';

import { logout } from '@/services/auth.service';

export const AdminSidebar = () => {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    window.location.replace('/admin/login');
  };

  const menuItems = [
    { icon: BookOpen, label: 'Cursos', href: '/admin/cursos' },
    { icon: Folder, label: 'Categorías', href: '/admin/categorias' },
    { icon: Video, label: 'Clases', href: '/admin/clases' },
    { icon: FileText, label: 'Materiales', href: '/admin/materiales' },
    { icon: Users, label: 'Usuarios', href: '/admin/usuarios' },
  ];

  return (
    <>
      {/* Botón flotante para móviles */}
      <button
        className="lg:hidden fixed bottom-6 right-6 z-[60] bg-[#157347] hover:bg-[#115c38] p-3.5 rounded-full shadow-lg text-white transition-colors cursor-pointer"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Alternar menú"
      >
        {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Overlay para móviles */}
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-[50] cursor-pointer"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
        fixed lg:sticky top-18 left-0 z-50 h-full
        flex flex-col w-62 py-6 px-4 shrink-0
        transition-transform duration-300 ease-in-out
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}
      >
        <nav className="flex-1 space-y-2 mb-4 ">
          {menuItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setIsOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-[#153D30] text-white border border-[#1A6B50]'
                    : 'text-white/60 hover:bg-white/5 hover:text-white'
                }`}
              >
                <item.icon className="w-5 h-5" />
                <span className="text-sm font-medium">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="pt-6 border-t border-[#2B332F]">
          <Link
            href="/dashboard"
            onClick={() => setIsOpen(false)}
            className="flex items-center gap-3 rounded-lg px-4 py-3 text-white/60 hover:bg-white/5 hover:text-white transition-colors"
          >
            <Home className="w-5 h-5 shrink-0" />
            <span className="text-sm font-medium">Volver a la vista inicial</span>
          </Link>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-white/60 hover:bg-white/5 hover:text-white transition-colors duration-200 cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-sm font-medium">Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  );
};
