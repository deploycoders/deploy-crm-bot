"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  Kanban,
  LayoutDashboard,
  Menu,
  MessageSquare,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";

interface BottomNavProps {
  onOpenMenu?: () => void;
  menuOpen?: boolean;
}

export function BottomNav({ onOpenMenu, menuOpen = false }: BottomNavProps) {
  const pathname = usePathname();
  const { activeTenant } = useAuth();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    const fetchUnread = async () => {
      if (!activeTenant?.id) return;
      try {
        const { data, error } = await supabase
          .from("conversations")
          .select("unread_count")
          .eq("tenant_id", activeTenant.id)
          .gt("unread_count", 0);

        if (!error && data) {
          const total = data.reduce((acc, c) => acc + (c.unread_count || 0), 0);
          setUnreadCount(total);
        }
      } catch {
        // ignore
      }
    };

    fetchUnread();
  }, [activeTenant?.id]);

  const navItems = [
    { href: "/", label: "Inicio", icon: LayoutDashboard, isActive: pathname === "/" },
    {
      href: "/chat",
      label: "Chats",
      icon: MessageSquare,
      badge: unreadCount > 0 ? (unreadCount > 99 ? "99+" : String(unreadCount)) : undefined,
      isActive: pathname.startsWith("/chat"),
    },
    { href: "/citas", label: "Agenda", icon: Calendar, isActive: pathname.startsWith("/citas") },
    { href: "/pipeline", label: "Pipeline", icon: Kanban, isActive: pathname.startsWith("/pipeline") },
  ];

  const isSecondaryRoute =
    pathname.startsWith("/contactos") ||
    pathname.startsWith("/catalogo") ||
    pathname.startsWith("/equipo") ||
    pathname.startsWith("/configuracion") ||
    pathname.startsWith("/admin");

  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-surface-container-lowest/95 backdrop-blur-md border-t border-line px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] [.chat-active-mobile_&]:hidden"
    >
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.isActive && !menuOpen;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors select-none ${
                active ? "text-primary" : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon className="w-5 h-5" />
                {item.badge && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary text-[10px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-1 font-medium">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Abrir menú completo"
          className={`relative flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors select-none ${
            menuOpen || isSecondaryRoute
              ? "text-primary"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <div className="relative flex items-center justify-center">
            <Menu className="w-5 h-5" />
          </div>
          <span className="text-[10px] mt-1 font-medium">Menú</span>
        </button>
      </div>
    </nav>
  );
}
