import React, { useState } from 'react';
import { api, setStoredToken } from '../../api/client';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { Logo } from '../../components/common/Logo';
import { ArrowRight, Lock, Mail, AlertCircle, CheckCircle } from 'lucide-react';

interface LoginPageProps {
  onSuccess?: (user: any) => void;
  onNavigateToRegister?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onNavigateToRegister }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLoginSuccess = (token: string, user: any) => {
    localStorage.clear();
    if (token) {
      localStorage.setItem('lifeflow_token', token);
      setStoredToken(token);
    }
    if (user) {
      localStorage.setItem('lifeflow_user', JSON.stringify(user));
    }

    setSuccessMsg(`¡Bienvenido de vuelta, ${user?.name || user?.email || 'Usuario'}!`);

    setTimeout(() => {
      if (onSuccess) {
        onSuccess(user);
      } else {
        window.location.href = '/dashboard';
      }
    }, 350);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Por favor completa tanto el email como la contraseña.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });

      const data = await response.json().catch(() => ({ error: 'Error en la respuesta del servidor' }));

      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }

      handleLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setError(err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credential: string) => {
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await api.googleAuth(credential);
      handleLoginSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message || 'Error en autenticación con Google');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] flex flex-col justify-center items-center px-4 py-12 selection:bg-white/20 selection:text-white">
      <div className="w-full max-w-md bg-[#161b22] border border-[#30363d] p-8 rounded-2xl shadow-2xl space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <Logo size={44} showText textClassName="text-2xl font-black text-white tracking-tight" />
          <p className="text-xs text-zinc-400 font-medium">
            Inicia sesión para acceder a tu agenda y productividad integral
          </p>
        </div>

        {/* Alerta de Error en Rojo */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 bg-red-950/60 border border-red-700/80 rounded-xl text-red-200 text-xs shadow-md animate-in fade-in duration-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
            <div className="leading-relaxed font-medium">{error}</div>
          </div>
        )}

        {/* Alerta de Éxito en Verde */}
        {successMsg && (
          <div
            role="status"
            className="flex items-center gap-2.5 p-3.5 bg-emerald-950/60 border border-emerald-700/80 rounded-xl text-emerald-200 text-xs shadow-md animate-in fade-in duration-200"
          >
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
            <span className="font-medium">{successMsg}</span>
          </div>
        )}

        {/* Formulario de Acceso Minimalista */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Campo Email */}
          <div className="space-y-1.5 text-left">
            <label className="text-xs font-semibold text-zinc-300 block">Email</label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 absolute left-3.5 text-zinc-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                required
                autoComplete="email"
                disabled={loading}
                className="w-full bg-[#0d1117] border border-[#30363d] focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none transition-all disabled:opacity-50"
              />
            </div>
          </div>

          {/* Campo Contraseña */}
          <div className="space-y-1.5 text-left">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-300">Contraseña</label>
            </div>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 absolute left-3.5 text-zinc-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                disabled={loading}
                className="w-full bg-[#0d1117] border border-[#30363d] focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none transition-all disabled:opacity-50"
              />
            </div>
          </div>

          {/* Botón Iniciar Sesión */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-white hover:bg-zinc-200 active:scale-[0.98] text-zinc-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50 mt-2"
          >
            {loading ? (
              <span className="animate-pulse">Iniciando sesión...</span>
            ) : (
              <>
                <span>Iniciar Sesión</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Separador */}
        <div className="relative flex items-center justify-center">
          <div className="border-t border-[#30363d] w-full" />
          <span className="bg-[#161b22] px-3 text-[10px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
            o
          </span>
          <div className="border-t border-[#30363d] w-full" />
        </div>

        {/* Opción Continuar con Google */}
        <div className="w-full flex justify-center">
          <GoogleSignInButton onSuccess={handleGoogleSuccess} disabled={loading} />
        </div>

        {/* Footer / Switch to Register */}
        <div className="pt-4 border-t border-[#30363d] text-center">
          <p className="text-xs text-zinc-400">
            ¿No tienes una cuenta aún?{' '}
            {onNavigateToRegister ? (
              <button
                type="button"
                onClick={onNavigateToRegister}
                className="text-white hover:underline font-semibold cursor-pointer"
              >
                Regístrate gratis
              </button>
            ) : (
              <a href="/registro" className="text-white hover:underline font-semibold">
                Regístrate gratis
              </a>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
