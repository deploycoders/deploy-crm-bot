"use client";

import React, { createContext, useContext, useEffect, useState, useTransition, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  AuthUser,
  Permission,
  TenantInfo,
  clearSession,
  deleteCookie,
  getCookie,
  hasPermission,
  saveSession,
  setCookie,
  ACTIVE_TENANT_COOKIE_NAME,
  ACTIVE_TENANT_STORAGE_KEY,
} from "@/lib/auth";

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  tenants: TenantInfo[];
  activeTenant: TenantInfo | null;
  setActiveTenant: (tenant: TenantInfo) => void;
  refreshTenants: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  can: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isSuperAdminMeta(sbUser: any): boolean {
  const email = String(sbUser?.email || "").toLowerCase();
  return email === "admin@salesbot.crm" || sbUser?.user_metadata?.role === "superadmin";
}

function mapSupabaseUserToAuthUser(
  sbUser: any,
  activeTenant?: TenantInfo | null,
  tenants?: TenantInfo[]
): AuthUser {
  const metadata = sbUser.user_metadata || {};
  const isSuper = isSuperAdminMeta(sbUser);
  const isOwnerOrAdmin = activeTenant?.role === "owner" || activeTenant?.role === "admin";
  const role: AuthUser["role"] = isSuper
    ? "superadmin"
    : metadata.role === "superadmin"
    ? "superadmin"
    : isOwnerOrAdmin
    ? "admin"
    : "agent";

  return {
    id: sbUser.id,
    email: sbUser.email || "",
    name: metadata.name || (sbUser.email ? sbUser.email.split("@")[0] : "Usuario"),
    role,
    roleLabel: isSuper
      ? "Super Administrador"
      : activeTenant?.role === "owner"
      ? "Propietario de Organización"
      : activeTenant?.role === "admin"
      ? "Administrador"
      : "Asesor",
    permissions: isSuper || isOwnerOrAdmin ? ["*"] : (metadata.permissions as Permission[]) || ["crm:read", "crm:write", "chat:manage", "chat:takeover"],
    avatar:
      metadata.avatar ||
      `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
        sbUser.email || "wappy"
      )}&backgroundColor=171719`,
    loggedAt: new Date().toISOString(),
    tenantId: activeTenant?.id,
    tenantName: activeTenant?.name,
    tenants: tenants || [],
    activeTenant: activeTenant || null,
  };
}

/**
 * Carga la lista de organizaciones autorizadas para este usuario a través de `/api/tenants`
 * (validado en servidor con Service Role, inmune a políticas RLS del navegador).
 * Fallback directo a `organization_members` sólo si la llamada HTTP falla.
 */
async function fetchUserTenants(userId: string, accessToken?: string): Promise<TenantInfo[]> {
  if (accessToken && typeof window !== "undefined") {
    try {
      const res = await fetch("/api/tenants", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.tenants)) {
          return json.tenants as TenantInfo[];
        }
      }
    } catch {
      // Fallback abajo
    }
  }

  try {
    const { data, error } = await supabase
      .from("organization_members")
      .select("tenant_id, role, is_active, tenants(id, slug, name, is_active)")
      .eq("user_id", userId)
      .eq("is_active", true);

    if (error || !data) return [];

    return (data || [])
      .filter((m: any) => m.tenants)
      .map((m: any) => ({
        id: m.tenants.id,
        slug: m.tenants.slug,
        name: m.tenants.name,
        role: m.role as TenantInfo["role"],
        isActive: Boolean(m.is_active && m.tenants.is_active !== false),
      }));
  } catch (err) {
    console.warn("Error cargando organizaciones del usuario:", err);
    return [];
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenants, setTenants] = useState<TenantInfo[]>([]);
  const [activeTenant, setActiveTenantState] = useState<TenantInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const router = useRouter();
  const [, startTransition] = useTransition();

  const syncTenantsForUser = useCallback(async (sbUser: any, accessToken?: string) => {
    const list = await fetchUserTenants(sbUser.id, accessToken);

    const savedTenantId =
      getCookie(ACTIVE_TENANT_COOKIE_NAME) ||
      (typeof window !== "undefined" ? localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY) : null);

    // IMPORTANTE: Sólo permitir un savedTenantId si pertenece explícitamente a `list` de este usuario.
    // Priorizar tenants activos cuando el usuario tiene varios, salvo SuperAdmin inspeccionando uno específico.
    const isSuper = isSuperAdminMeta(sbUser);
    const matchedSaved = list.find((t) => t.id === savedTenantId);
    const preferredDefault = list.find((t) => t.isActive) || list[0] || null;
    const active =
      matchedSaved && (isSuper || matchedSaved.isActive || !preferredDefault?.isActive)
        ? matchedSaved
        : preferredDefault;

    if (active) {
      setCookie(ACTIVE_TENANT_COOKIE_NAME, active.id, 30);
      if (typeof window !== "undefined") {
        localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, active.id);
      }
    } else {
      deleteCookie(ACTIVE_TENANT_COOKIE_NAME);
      if (typeof window !== "undefined") {
        localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
      }
    }

    const authUser = mapSupabaseUserToAuthUser(sbUser, active, list);
    setUser(authUser);
    setTenants(list);
    setActiveTenantState(active);
    return { authUser, active, list };
  }, []);

  const refreshTenants = useCallback(async () => {
    if (!user?.id) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      await syncTenantsForUser(session.user, session.access_token);
    }
  }, [user?.id, syncTenantsForUser]);

  const setActiveTenant = (tenant: TenantInfo) => {
    setActiveTenantState(tenant);
    setCookie(ACTIVE_TENANT_COOKIE_NAME, tenant.id, 30);
    if (typeof window !== "undefined") {
      localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, tenant.id);
    }
    if (user) {
      const updatedUser: AuthUser = {
        ...user,
        tenantId: tenant.id,
        tenantName: tenant.name,
        activeTenant: tenant,
        roleLabel:
          user.role === "superadmin"
            ? "Super Administrador"
            : tenant.role === "owner"
            ? "Propietario de Organización"
            : tenant.role === "admin"
            ? "Administrador"
            : "Asesor",
      };
      setUser(updatedUser);
      saveSession(updatedUser);
    }
  };

  useEffect(() => {
    let mounted = true;

    async function initSession() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user && mounted) {
          const { authUser } = await syncTenantsForUser(session.user, session.access_token);
          saveSession(authUser, session.access_token);
        } else {
          clearSession();
          if (mounted) {
            setUser(null);
            setTenants([]);
            setActiveTenantState(null);
          }
        }
      } catch (e) {
        console.warn("Error inicializando sesión:", e);
        if (mounted) {
          setUser(null);
          setTenants([]);
          setActiveTenantState(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    initSession();

    // Escuchar cambios de autenticación sin deadlock en navigator.locks
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        const sbUser = session.user;
        const accessToken = session.access_token;
        setTimeout(() => {
          if (!mounted) return;
          syncTenantsForUser(sbUser, accessToken)
            .then(({ authUser }) => {
              if (mounted) saveSession(authUser, accessToken);
            })
            .catch((err) => {
              console.warn("Error sincronizando organizaciones tras SIGNED_IN:", err);
            });
        }, 0);
      } else if (event === "SIGNED_OUT") {
        clearSession();
        setUser(null);
        setTenants([]);
        setActiveTenantState(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [syncTenantsForUser]);

  const login = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    if (!email.trim() || !pass.trim()) {
      return { success: false, error: "Por favor ingresa tu correo y contraseña." };
    }

    try {
      // Limpiar cualquier selección previa de organización antes de autenticar otra cuenta
      clearSession();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: pass.trim(),
      });

      if (error) {
        const msg =
          error.message === "Invalid login credentials"
            ? "Correo o contraseña incorrectos. Verifica tus credenciales."
            : error.message;
        return { success: false, error: msg };
      }

      if (data?.user) {
        let authUser: AuthUser;
        try {
          const synced = await Promise.race([
            syncTenantsForUser(data.user, data.session?.access_token),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
          ]);
          authUser = synced ? synced.authUser : mapSupabaseUserToAuthUser(data.user, null, []);
        } catch {
          authUser = mapSupabaseUserToAuthUser(data.user, null, []);
        }

        setUser(authUser);
        saveSession(authUser, data.session?.access_token);

        if (typeof window !== "undefined") {
          window.location.assign("/");
        } else {
          startTransition(() => {
            router.replace("/");
            router.refresh();
          });
        }

        return { success: true };
      }

      return { success: false, error: "No se pudo obtener información del usuario." };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "Error al conectar con el servidor de autenticación.",
      };
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.error("Error cerrando sesión:", e);
    } finally {
      clearSession();
      setUser(null);
      setTenants([]);
      setActiveTenantState(null);
      if (typeof window !== "undefined") {
        window.location.assign("/login");
      } else {
        startTransition(() => {
          router.push("/login");
          router.refresh();
        });
      }
    }
  };

  const can = (permission: Permission): boolean => {
    return hasPermission(user, permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        tenants,
        activeTenant,
        setActiveTenant,
        refreshTenants,
        login,
        logout,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe ser utilizado dentro de un AuthProvider");
  }
  return context;
}
