"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { WappyLogo } from "@/components/WappyLogo";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function initRecovery() {
      try {
        // Soportar flujo PKCE (?code=...) o flujo implícito (#access_token=...)
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const code = params.get("code");
          if (code) {
            await supabase.auth.exchangeCodeForSession(code);
          }
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (mounted && session) {
          setReady(true);
        }
      } catch (err: any) {
        if (mounted) {
          setError(err?.message || "El enlace de recuperación no es válido o ha expirado.");
        }
      } finally {
        if (mounted) setChecking(false);
      }
    }

    initRecovery();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session && mounted) {
        setReady(true);
        setChecking(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setSaving(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message || "No se pudo actualizar la contraseña.");
      } else {
        setDone(true);
      }
    } catch {
      setError("Error al actualizar la contraseña. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background text-on-surface">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <WappyLogo variant="wordmark" className="h-8 w-auto" />
          <p className="text-xs text-on-surface-variant">
            Crea una nueva contraseña para tu cuenta
          </p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-6 shadow-sm">
          {error && (
            <div className="mb-4 rounded-[10px] border border-error/25 bg-error/10 px-3 py-2.5 text-xs text-error">
              {error}
            </div>
          )}

          {done ? (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto size-11 rounded-xl border border-primary/25 bg-primary/10 flex items-center justify-center text-primary">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-on-surface">Contraseña actualizada</h2>
                <p className="text-xs text-on-surface-variant">
                  Ya puedes iniciar sesión con tu nueva contraseña.
                </p>
              </div>
              <Link
                href="/login"
                className="w-full h-10 rounded-[10px] bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold inline-flex items-center justify-center transition-colors"
              >
                Ir al inicio de sesión
              </Link>
            </div>
          ) : checking ? (
            <div className="py-8 text-center text-xs text-on-surface-variant">
              Validando enlace de recuperación...
            </div>
          ) : !ready ? (
            <div className="space-y-4 text-center py-2">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Este enlace ha expirado o ya fue utilizado. Solicita uno nuevo desde la pantalla de inicio de sesión.
              </p>
              <Link
                href="/login"
                className="w-full h-10 rounded-[10px] border border-line bg-surface-container hover:bg-surface-container-high text-xs font-medium text-on-surface inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver al login</span>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-on-surface-variant">
                  Nueva contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-9 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite la contraseña"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full h-10 rounded-[10px] bg-primary hover:bg-primary-container text-on-primary text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Actualizando..." : "Guardar nueva contraseña"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
