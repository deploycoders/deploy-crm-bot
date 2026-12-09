"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { WappyLogo } from "@/components/WappyLogo";

export default function LoginPage() {
  const { login } = useAuth();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoverySent, setRecoverySent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await login(email, password);
      if (!result.success && result.error) {
        setError(result.error);
        setLoading(false);
      }
    } catch {
      setError("No se pudo iniciar sesión. Inténtalo de nuevo.");
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Ingresa tu correo electrónico.");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });

      if (resetError) {
        setError(resetError.message || "No se pudo enviar el enlace de recuperación.");
      } else {
        setRecoverySent(true);
      }
    } catch {
      setError("Error al solicitar el restablecimiento. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background text-on-surface">
      <div className="w-full max-w-sm space-y-6">
        {/* Marca */}
        <div className="flex flex-col items-center text-center space-y-3">
          <WappyLogo variant="wordmark" className="h-8 w-auto" />
          <p className="text-xs text-on-surface-variant">
            {mode === "login"
              ? "Inicia sesión para acceder a tu espacio de trabajo"
              : "Recupera el acceso a tu cuenta"}
          </p>
        </div>

        {/* Tarjeta */}
        <div className="rounded-xl border border-line bg-panel p-6 shadow-sm">
          {error && (
            <div className="mb-4 rounded-[10px] border border-error/25 bg-error/10 px-3 py-2.5 text-xs text-error">
              {error}
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="email-input"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@empresa.com"
                    required
                    autoComplete="email"
                    className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password-input"
                    className="block text-xs font-medium text-on-surface-variant"
                  >
                    Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError(null);
                      setRecoverySent(false);
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="password-input"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    autoComplete="current-password"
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

              <button
                type="submit"
                id="submit-login-btn"
                disabled={loading}
                className="w-full h-10 rounded-[10px] bg-primary hover:bg-primary-container text-on-primary text-sm font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{loading ? "Ingresando..." : "Iniciar sesión"}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : recoverySent ? (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto size-11 rounded-xl border border-primary/25 bg-primary/10 flex items-center justify-center text-primary">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-on-surface">Revisa tu correo</h2>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Si <strong className="text-on-surface">{email}</strong> está registrado, recibirás un enlace para crear una nueva contraseña.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setRecoverySent(false);
                  setError(null);
                }}
                className="w-full h-10 rounded-[10px] border border-line bg-surface-container hover:bg-surface-container-high text-xs font-medium text-on-surface inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver al inicio de sesión</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="forgot-email-input"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="forgot-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@empresa.com"
                    required
                    autoComplete="email"
                    className="w-full h-10 rounded-[10px] border border-line bg-background pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-[10px] bg-primary hover:bg-primary-container text-on-primary text-sm font-semibold transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{loading ? "Enviando enlace..." : "Enviar enlace de recuperación"}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="w-full text-xs text-on-surface-variant hover:text-on-surface inline-flex items-center justify-center gap-1.5 pt-1 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver al inicio de sesión</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
