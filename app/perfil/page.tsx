"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Moon,
  Save,
  Shield,
  Sun,
  User,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export default function PerfilPage() {
  const { user, activeTenant, refreshTenants, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  // Perfil básico
  const [name, setName] = useState(user?.name || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Cambio de contraseña
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [passSaved, setPassSaved] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setProfileError("El nombre no puede estar vacío.");
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileSaved(false);

    try {
      const { error } = await supabase.auth.updateUser({
        data: { name: cleanName },
      });

      if (error) {
        setProfileError(error.message || "No se pudo actualizar tu nombre.");
      } else {
        await refreshTenants();
        setProfileSaved(true);
        setTimeout(() => setProfileSaved(false), 3000);
      }
    } catch {
      setProfileError("Error de conexión al guardar tu perfil.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSaved(false);

    if (newPassword.length < 8) {
      setPassError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError("Las contraseñas no coinciden.");
      return;
    }

    setSavingPass(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPassError(error.message || "No se pudo actualizar la contraseña.");
      } else {
        setNewPassword("");
        setConfirmPassword("");
        setPassSaved(true);
        setTimeout(() => setPassSaved(false), 4000);
      }
    } catch {
      setPassError("Error de conexión al cambiar la contraseña.");
    } finally {
      setSavingPass(false);
    }
  };

  const initials = (name || user?.email || "US").slice(0, 2).toUpperCase();

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Encabezado */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-on-surface">
            Mi perfil
          </h1>
          <p className="text-sm text-on-surface-variant">
            Administra tus datos personales, tu contraseña de acceso y tus preferencias visuales.
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-[10px] border border-line bg-panel hover:bg-surface-container text-xs font-medium text-on-surface-variant hover:text-error transition-colors self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tarjeta 1: Información Personal */}
        <section className="rounded-xl border border-line bg-panel p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-line">
            <div className="size-12 rounded-full bg-surface-container border border-line flex items-center justify-center text-sm font-semibold text-on-surface shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-on-surface truncate">
                {user?.name || "Usuario"}
              </h2>
              <p className="text-xs text-on-surface-variant truncate">
                {user?.email || "—"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-[10px] border border-line bg-background p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-outline">
                <Building2 className="w-3.5 h-3.5" />
                <span>Espacio de trabajo</span>
              </div>
              <p className="mt-1 text-xs font-medium text-on-surface truncate">
                {activeTenant?.name || "Sin asignar"}
              </p>
            </div>
            <div className="rounded-[10px] border border-line bg-background p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-outline">
                <Shield className="w-3.5 h-3.5" />
                <span>Rol de acceso</span>
              </div>
              <p className="mt-1 text-xs font-medium text-on-surface truncate">
                {user?.roleLabel || "Asesor"}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface-variant">
                Nombre completo
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tu nombre"
                  required
                  className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface-variant">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={user?.email || ""}
                  disabled
                  className="w-full h-10 rounded-[10px] border border-line bg-surface-container pl-9 pr-3 text-sm text-on-surface-variant cursor-not-allowed"
                />
              </div>
            </div>

            {profileError && (
              <div className="rounded-[10px] border border-error/25 bg-error/10 px-3 py-2 text-xs text-error">
                {profileError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-[10px] bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {profileSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>
                  {savingProfile ? "Guardando..." : profileSaved ? "Guardado" : "Guardar cambios"}
                </span>
              </button>
            </div>
          </form>
        </section>

        {/* Tarjeta 2: Seguridad y Contraseña */}
        <section className="rounded-xl border border-line bg-panel p-5 sm:p-6 space-y-5">
          <div className="pb-4 border-b border-line">
            <h2 className="text-base font-semibold text-on-surface">Seguridad y contraseña</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Actualiza tu contraseña de acceso en cualquier momento.
            </p>
          </div>

          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface-variant">
                Nueva contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPasswords ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-9 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords(!showPasswords)}
                  aria-label={showPasswords ? "Ocultar contraseñas" : "Ver contraseñas"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors"
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-on-surface-variant">
                Confirmar nueva contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPasswords ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                />
              </div>
            </div>

            {passError && (
              <div className="rounded-[10px] border border-error/25 bg-error/10 px-3 py-2 text-xs text-error">
                {passError}
              </div>
            )}

            {passSaved && (
              <div className="rounded-[10px] border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">
                Contraseña actualizada correctamente.
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPass || !newPassword || !confirmPassword}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-[10px] bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{savingPass ? "Actualizando..." : "Actualizar contraseña"}</span>
              </button>
            </div>
          </form>

          {/* Preferencia de apariencia */}
          <div className="pt-4 border-t border-line flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-on-surface">Apariencia</p>
              <p className="text-[11px] text-on-surface-variant">
                Elige el tema visual para este navegador.
              </p>
            </div>

            <div className="inline-flex items-center rounded-[10px] border border-line bg-background p-1 gap-1">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  theme === "light"
                    ? "bg-primary/15 text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  theme === "dark"
                    ? "bg-primary/15 text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Oscuro</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
