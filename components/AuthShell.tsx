"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Bot, ChevronRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Sidebar } from "@/components/Sidebar";
import { BottomNav } from "@/components/BottomNav";
import { GlobalNotifications } from "@/components/GlobalNotifications";

const SIDEBAR_STORAGE_KEY = "crm_sidebar_collapsed";

export function AuthShell({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const isLoginPage = pathname === "/login";

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") setSidebarCollapsed(true);
    } catch {
      // ignore
    }
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (!loading) {
      if (!isAuthenticated && !isLoginPage) {
        router.replace("/login");
      } else if (isAuthenticated && isLoginPage) {
        router.replace("/");
      }
    }
  }, [isAuthenticated, loading, isLoginPage, router]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#171719] p-4 text-center">
        <div className="size-11 rounded-xl border border-[#343438] bg-[#1E1E21] grid place-items-center">
          <Bot className="w-5 h-5 text-[#34D399] animate-pulse" />
        </div>
        <p className="mt-4 text-sm font-medium text-[#F4F4F5]">SalesBot CRM</p>
        <p className="mt-1 text-xs text-[#A1A1AA]">Cargando espacio de trabajo...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const userInitial = user?.name ? user.name.slice(0, 2).toUpperCase() : "US";

  const getSectionTitle = () => {
    if (pathname === "/") return "Dashboard";
    if (pathname.startsWith("/chat")) return "Conversaciones";
    if (pathname.startsWith("/contactos")) return "Contactos";
    if (pathname.startsWith("/pipeline")) return "Pipeline";
    if (pathname.startsWith("/catalogo")) return "Catálogo";
    if (pathname.startsWith("/citas")) return "Agenda";
    if (pathname.startsWith("/equipo")) return "Equipo";
    if (pathname.startsWith("/configuracion")) return "Configuración";
    if (pathname.startsWith("/admin/tenants")) return "Tenants";
    if (pathname.startsWith("/admin/audit")) return "Auditoría";
    return "Panel";
  };

  const orgName = user?.activeTenant?.name || "Organización principal";
  const sectionTitle = getSectionTitle();
  const isChatPage = pathname.startsWith("/chat");

  return (
    <>
      <GlobalNotifications />
      <div className="min-h-screen bg-[#171719] text-[#F4F4F5]">
        {/* Sidebar colapsable */}
        <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} />

        {/* Contenido principal adaptativo al ancho del sidebar */}
        <div
          className={`pl-0 transition-[padding] duration-200 ${
            sidebarCollapsed ? "md:pl-[68px]" : "md:pl-[240px]"
          }`}
        >
          {/* Header móvil compacto */}
          <header
            data-mobile-header
            className={`md:hidden sticky top-0 z-40 h-14 bg-[#171719]/95 backdrop-blur-md border-b border-[#27272A] px-4 items-center justify-between [.chat-active-mobile_&]:hidden ${
              isChatPage ? "hidden" : "flex"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-[#1E1E21] border border-[#343438] flex items-center justify-center text-[#34D399] shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm text-[#F4F4F5] truncate leading-tight">
                  {sectionTitle}
                </p>
                <p className="text-[11px] text-[#A1A1AA] truncate leading-tight mt-0.5">
                  {orgName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#1E1E21] border border-[#343438] text-[11px] text-[#A1A1AA]">
                <span className="size-1.5 rounded-full bg-[#34D399]" />
                WhatsApp
              </span>
              <div
                className="size-8 rounded-full bg-[#232326] border border-[#343438] flex items-center justify-center text-[#F4F4F5] font-semibold text-xs"
                title={user?.name || "Usuario"}
              >
                {userInitial}
              </div>
            </div>
          </header>

          {/* Barra superior fija minimalista para escritorio */}
          <header
            className={`hidden md:flex fixed top-0 right-0 h-14 bg-[#171719]/90 backdrop-blur-md border-b border-[#27272A] z-40 items-center justify-between px-6 transition-[left] duration-200 ${
              sidebarCollapsed ? "left-[68px]" : "left-[240px]"
            }`}
          >
            {/* Breadcrumb compacto */}
            <nav aria-label="Ruta actual" className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="text-[#A1A1AA] truncate max-w-[220px]">{orgName}</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#52525B] shrink-0" />
              <span className="text-[#F4F4F5] font-medium truncate">{sectionTitle}</span>
            </nav>

            {/* Controles derechos compactos */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1E1E21] border border-[#2E2E32] text-xs text-[#A1A1AA]">
                <span className="size-1.5 rounded-full bg-[#34D399]" />
                <span>WhatsApp conectado</span>
              </div>

              <button
                type="button"
                title="Notificaciones"
                className="size-8 rounded-[10px] bg-[#1E1E21] border border-[#2E2E32] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#343438] transition-colors"
              >
                <Bell className="w-4 h-4" />
              </button>

              <div
                className="size-8 rounded-full bg-[#232326] border border-[#343438] flex items-center justify-center text-[#F4F4F5] font-semibold text-xs"
                title={user?.name || "Usuario"}
              >
                {userInitial}
              </div>
            </div>
          </header>

          {/* Área de contenido */}
          <main
            className={`relative bg-[#171719] ${
              isChatPage
                ? "pt-0 md:pt-14 pb-0 md:pb-0 h-[100dvh] md:h-screen overflow-hidden"
                : "pt-0 md:pt-14 pb-20 md:pb-8 min-h-screen"
            }`}
          >
            {children}
          </main>
        </div>

        {/* Navegación inferior móvil */}
        <BottomNav />
      </div>
    </>
  );
}
