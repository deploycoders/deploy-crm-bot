"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BellOff,
  Bot,
  Building2,
  Calendar,
  ChevronsUpDown,
  FileCheck2,
  Kanban,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Shield,
  Users,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { playMessageChime, initAudio } from "@/lib/sound";
import { tenantRequestHeaders } from "@/lib/tenantClient";
import {
  getNotificationPermission,
  isPushEnabled,
  requestNotificationPermission,
  setPushEnabled,
  supportsNotifications,
} from "@/lib/notifications";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  activeMatch: (path: string) => boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout, tenants, activeTenant, setActiveTenant, refreshTenants } = useAuth();
  const [handoffCount, setHandoffCount] = useState<number>(0);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [pushNotifEnabled, setPushNotifEnabled] = useState<boolean>(false);
  const [pushPermission, setPushPermission] =
    useState<ReturnType<typeof getNotificationPermission>>("unavailable");

  // Selector de Organización
  const [isOrgDropdownOpen, setIsOrgDropdownOpen] = useState(false);
  const [showCreateOrgModal, setShowCreateOrgModal] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOrgDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchHandoffCount = async () => {
    if (!activeTenant?.id) return;
    try {
      const { count, error } = await supabase
        .from("conversations")
        .select("*", { count: "exact", head: true })
        .eq("status", "waiting_agent")
        .eq("tenant_id", activeTenant.id);
      if (!error && count !== null) setHandoffCount(count);
    } catch {
      // ignore
    }
  };

  const fetchUnreadCount = async () => {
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

  useEffect(() => {
    fetchHandoffCount();
    fetchUnreadCount();
    setPushPermission(getNotificationPermission());
    setPushNotifEnabled(isPushEnabled());

    if (!activeTenant?.id) return;

    const channel = supabase
      .channel(`sidebar-realtime-${activeTenant.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: `tenant_id=eq.${activeTenant.id}`,
        },
        () => {
          fetchHandoffCount();
          fetchUnreadCount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeTenant?.id]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      initAudio().then(() => playMessageChime());
    }
  };

  const togglePush = async () => {
    if (!supportsNotifications()) return;
    if (!pushNotifEnabled) {
      const granted = await requestNotificationPermission();
      if (granted) {
        setPushEnabled(true);
        setPushNotifEnabled(true);
        setPushPermission("granted");
      } else {
        setPushPermission(getNotificationPermission());
      }
    } else {
      setPushEnabled(false);
      setPushNotifEnabled(false);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    setOrgError(null);

    try {
      const headers = await tenantRequestHeaders();
      const res = await fetch("/api/tenants", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: newOrgName.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setOrgError(data.error || "No se pudo crear la organización.");
      } else {
        setNewOrgName("");
        setShowCreateOrgModal(false);
        await refreshTenants();
        if (data.tenant) setActiveTenant(data.tenant);
      }
    } catch (err: any) {
      setOrgError(err?.message || "Error al conectar con el servidor.");
    } finally {
      setCreatingOrg(false);
    }
  };

  const userName = user?.name || user?.email?.split("@")[0] || "Admin";
  const userInitials = userName.slice(0, 2).toUpperCase();
  const isSuperAdmin =
    user?.role === "superadmin" ||
    user?.permissions?.includes("*") ||
    user?.email?.toLowerCase() === "admin@salesbot.crm";

  const navGroups: NavGroup[] = [
    {
      title: "Principal",
      items: [
        {
          href: "/",
          label: "Dashboard",
          icon: LayoutDashboard,
          activeMatch: (p) => p === "/",
        },
        {
          href: "/chat",
          label: "Conversaciones",
          icon: MessageSquare,
          badge: unreadCount > 0 ? (unreadCount > 99 ? "99+" : String(unreadCount)) : undefined,
          activeMatch: (p) => p.startsWith("/chat"),
        },
        {
          href: "/contactos",
          label: "Contactos",
          icon: UserRound,
          activeMatch: (p) => p.startsWith("/contactos"),
        },
      ],
    },
    {
      title: "Operación",
      items: [
        {
          href: "/pipeline",
          label: "Pipeline",
          icon: Kanban,
          activeMatch: (p) => p.startsWith("/pipeline"),
        },
        {
          href: "/citas",
          label: "Agenda",
          icon: Calendar,
          activeMatch: (p) => p.startsWith("/citas"),
        },
        {
          href: "/catalogo",
          label: "Catálogo",
          icon: Package,
          activeMatch: (p) => p.startsWith("/catalogo"),
        },
      ],
    },
    {
      title: "Administración",
      items: [
        {
          href: "/equipo",
          label: "Equipo",
          icon: Users,
          activeMatch: (p) => p.startsWith("/equipo"),
        },
        ...(isSuperAdmin
          ? [
              {
                href: "/admin/tenants",
                label: "Tenants",
                icon: Shield,
                badge: "SaaS",
                activeMatch: (p: string) => p.startsWith("/admin/tenants"),
              },
            ]
          : []),
        {
          href: "/configuracion",
          label: "Configuración",
          icon: Settings,
          activeMatch: (p) => p.startsWith("/configuracion"),
        },
        {
          href: "/admin/audit",
          label: "Auditoría",
          icon: FileCheck2,
          activeMatch: (p) => p.startsWith("/admin/audit"),
        },
      ],
    },
  ];

  return (
    <>
      <aside
        className={`hidden md:flex fixed left-0 top-0 h-full bg-[#121214] border-r border-[#27272A] z-50 flex-col justify-between transition-[width] duration-200 ${
          collapsed ? "w-[68px]" : "w-[240px]"
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Header de Marca + Botón Colapsar */}
          <div
            className={`h-14 flex items-center border-b border-[#27272A] shrink-0 ${
              collapsed ? "justify-center px-2" : "justify-between px-4"
            }`}
          >
            {!collapsed && (
              <Link href="/" className="flex items-center gap-2 min-w-0 group">
                <div className="size-7 rounded-lg bg-[#1E1E21] border border-[#343438] flex items-center justify-center text-[#34D399] shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <span className="font-semibold text-[13px] text-[#F4F4F5] tracking-tight truncate">
                  SalesBot CRM
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#34D399]/10 text-[10px] font-medium text-[#34D399] shrink-0">
                  <span className="size-1.5 rounded-full bg-[#34D399]" />
                  LIVE
                </span>
              </Link>
            )}

            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
              className="size-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232326] transition-colors shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Selector Compacto de Organización */}
          <div className={`px-3 pt-3 pb-2 shrink-0 ${collapsed ? "px-2" : ""}`} ref={dropdownRef}>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsOrgDropdownOpen(!isOrgDropdownOpen)}
                title={activeTenant?.name || "Seleccionar organización"}
                className={`w-full flex items-center rounded-[10px] bg-[#1E1E21] hover:bg-[#232326] border border-[#2E2E32] transition-colors text-left ${
                  collapsed ? "justify-center p-2" : "justify-between px-2.5 py-1.5"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                  {!collapsed && (
                    <span className="text-xs font-medium text-[#F4F4F5] truncate">
                      {activeTenant?.name || "Sin organización"}
                    </span>
                  )}
                </div>
                {!collapsed && (
                  <ChevronsUpDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                )}
              </button>

              {isOrgDropdownOpen && (
                <div
                  className={`absolute top-full mt-1.5 bg-[#1E1E21] border border-[#343438] rounded-xl shadow-lg p-1.5 z-50 ${
                    collapsed ? "left-0 w-56" : "left-0 right-0"
                  }`}
                >
                  <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#71717A] mb-1">
                    Organizaciones
                  </div>
                  <div className="max-h-44 overflow-y-auto space-y-0.5">
                    {tenants.map((t) => {
                      const isSelected = t.id === activeTenant?.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setActiveTenant(t);
                            setIsOrgDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition text-left ${
                            isSelected
                              ? "bg-[#2C2C30] text-[#F4F4F5] font-medium"
                              : "text-[#A1A1AA] hover:bg-[#232326] hover:text-[#F4F4F5]"
                          }`}
                        >
                          <span className="truncate">{t.name}</span>
                          <span className="text-[10px] capitalize text-[#71717A] ml-2 shrink-0">
                            {t.role}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-1.5 pt-1.5 border-t border-[#2E2E32] space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOrgDropdownOpen(false);
                        setShowCreateOrgModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#34D399] hover:bg-[#232326] transition font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nueva organización</span>
                    </button>

                    {isSuperAdmin && (
                      <Link
                        href="/admin/tenants"
                        onClick={() => setIsOrgDropdownOpen(false)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#A1A1AA] hover:bg-[#232326] hover:text-[#F4F4F5] transition"
                      >
                        <span className="flex items-center gap-2">
                          <Shield className="w-3.5 h-3.5 text-[#34D399]" />
                          <span>Portal Master</span>
                        </span>
                        <span className="text-[10px] font-mono text-[#71717A]">SaaS</span>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Navegación Agrupada */}
          <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                {!collapsed ? (
                  <p className="px-2.5 text-[11px] font-medium text-[#71717A] tracking-wide">
                    {group.title}
                  </p>
                ) : (
                  <div className="mx-2 my-1 h-px bg-[#27272A]" />
                )}

                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = item.activeMatch(pathname);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={collapsed ? item.label : undefined}
                        className={`flex items-center rounded-[10px] text-[13px] transition-colors ${
                          collapsed
                            ? "justify-center p-2"
                            : "justify-between px-2.5 py-1.5"
                        } ${
                          active
                            ? "bg-[#F4F4F5] text-[#171719] font-medium"
                            : "text-[#A1A1AA] hover:bg-[#1E1E21] hover:text-[#F4F4F5]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? "text-[#171719]" : "text-[#71717A]"
                            }`}
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </div>

                        {!collapsed && item.badge && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-medium rounded-md shrink-0 ${
                              active
                                ? "bg-[#171719]/10 text-[#171719]"
                                : "bg-[#232326] text-[#A1A1AA]"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Pie del Sidebar: Handoff discreto + Perfil + Controles */}
        <div className="p-3 border-t border-[#27272A] space-y-2.5 shrink-0">
          {handoffCount > 0 && !collapsed && (
            <Link
              href="/chat"
              className="flex items-center justify-between px-2.5 py-2 rounded-[10px] bg-amber-400/10 border border-amber-400/20 text-amber-300 hover:bg-amber-400/15 transition-colors text-xs"
            >
              <span className="truncate font-medium">
                {handoffCount} {handoffCount === 1 ? "esperando asesor" : "esperando asesor"}
              </span>
              <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
            </Link>
          )}

          {/* Perfil compacto */}
          <div
            className={`flex items-center ${
              collapsed ? "justify-center" : "justify-between gap-2 px-1"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-full bg-[#232326] border border-[#343438] flex items-center justify-center text-xs font-semibold text-[#F4F4F5] shrink-0">
                {userInitials}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F4F4F5] truncate leading-tight">
                    {userName}
                  </p>
                  <p className="text-[11px] text-[#71717A] truncate leading-tight mt-0.5">
                    {user?.email || "Usuario CRM"}
                  </p>
                </div>
              )}
            </div>

            {!collapsed && (
              <button
                onClick={logout}
                type="button"
                title="Cerrar sesión"
                className="size-7 rounded-lg flex items-center justify-center text-[#71717A] hover:text-[#F87171] hover:bg-[#1E1E21] transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Controles secundarios de sonido / push */}
          {!collapsed && (
            <div className="flex items-center justify-between pt-2 border-t border-[#232326] px-1 text-[11px] text-[#71717A]">
              <button
                onClick={toggleSound}
                type="button"
                className="flex items-center gap-1.5 hover:text-[#F4F4F5] transition-colors"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>Sonido</span>
              </button>

              <button
                onClick={togglePush}
                type="button"
                disabled={pushPermission === "denied"}
                className={`flex items-center gap-1.5 transition-colors ${
                  pushNotifEnabled
                    ? "text-[#34D399]"
                    : pushPermission === "denied"
                    ? "opacity-40 cursor-not-allowed"
                    : "hover:text-[#F4F4F5]"
                }`}
              >
                {pushNotifEnabled ? (
                  <Bell className="w-3.5 h-3.5" />
                ) : (
                  <BellOff className="w-3.5 h-3.5" />
                )}
                <span>Avisos</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Modal Crear Organización */}
      {showCreateOrgModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#343438] bg-[#1E1E21] p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[#F4F4F5]">Nueva organización</h3>
              <button
                type="button"
                onClick={() => setShowCreateOrgModal(false)}
                className="text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[#A1A1AA] block mb-1.5">
                  Nombre de la organización
                </label>
                <input
                  type="text"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="Ej: Clínica Dental Norte"
                  required
                  className="w-full rounded-[10px] border border-[#343438] bg-[#171719] px-3 py-2 text-xs text-[#F4F4F5] placeholder:text-[#71717A] outline-none focus:border-[#34D399] transition"
                />
              </div>

              {orgError && (
                <p className="text-xs text-[#F87171] bg-[#F87171]/10 border border-[#F87171]/20 rounded-lg p-2">
                  {orgError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateOrgModal(false)}
                  className="px-3.5 py-1.5 rounded-[10px] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232326] transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingOrg || !newOrgName.trim()}
                  className="px-4 py-1.5 rounded-[10px] text-xs font-semibold bg-[#34D399] text-[#091912] hover:bg-[#2DD4A8] transition disabled:opacity-40"
                >
                  {creatingOrg ? "Creando..." : "Crear"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
