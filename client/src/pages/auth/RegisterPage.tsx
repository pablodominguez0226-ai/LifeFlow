import React, { useState } from 'react';
import { api } from '../../api/client';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { Logo } from '../../components/common/Logo';
import { ArrowRight, Lock, Mail, User, AlertCircle, CheckCircle } from 'lucide-react';

interface RegisterPageProps {
  onSuccess: (user: any) => void;
  onNavigateToLogin: () => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onSuccess, onNavigateToLogin }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setError('Por favor completa todos los campos.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      localStorage.clear();
      const res = await api.register({ name, email, password });
      if (res.token) {
        localStorage.setItem('lifeflow_token', res.token);
      }
      if (res.user) {
        localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
      }
      setSuccessMsg(`¡Cuenta creada con éxito! Bienvenido, ${res.user?.name || res.user?.email}.`);
      setTimeout(() => {
        onSuccess(res.user);
      }, 500);
    } catch (err: any) {
      setError(err.message || 'Error al registrar usuario');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credential: string) => {
    setLoading(true);
    setError(null);
    try {
      localStorage.clear();
      const res = await api.googleAuth(credential);
      if (res.token) {
        localStorage.setItem('lifeflow_token', res.token);
      }
      if (res.user) {
        localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
      }
      setSuccessMsg(`¡Bienvenido, ${res.user?.name || res.user?.email}!`);
      setTimeout(() => {
        onSuccess(res.user);
      }, 500);
    } catch (err: any) {
      setError(err.message || 'Error en Google Sign-In');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090B] flex flex-col justify-center items-center px-4 py-12 selection:bg-white/20 selection:text-white">
      <div className="w-full max-w-md space-y-8 bg-[#121215] border border-[#27272A] p-8 rounded-3xl shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <Logo size={42} showText textClassName="text-2xl font-black text-white" />
          <p className="text-xs text-zinc-400 font-medium">
            Crea tu cuenta gratis y empieza a optimizar tu rutina
          </p>
        </div>

        {/* Error / Success Notifications */}
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-950/40 border border-red-800/60 rounded-xl text-red-300 text-xs animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-emerald-300 text-xs animate-in fade-in">
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Official Google Sign-In */}
        <div className="space-y-4">
          <GoogleSignInButton onSuccess={handleGoogleSuccess} disabled={loading} />

          <div className="relative flex items-center justify-center">
            <div className="border-t border-zinc-800 w-full" />
            <span className="bg-[#121215] px-3 text-[11px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
              o regístrate con email
            </span>
            <div className="border-t border-zinc-800 w-full" />
          </div>
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-300 block">Nombre completo</label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 absolute left-3.5 text-zinc-500" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre completo"
                required
                className="w-full bg-[#18181B] border border-[#27272A] focus:border-zinc-500 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-300 block">Email</label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 absolute left-3.5 text-zinc-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                required
                className="w-full bg-[#18181B] border border-[#27272A] focus:border-zinc-500 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-300 block">Contraseña</label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 absolute left-3.5 text-zinc-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                required
                className="w-full bg-[#18181B] border border-[#27272A] focus:border-zinc-500 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-zinc-300 block">Confirmar Contraseña</label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 absolute left-3.5 text-zinc-500" />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite tu contraseña"
                required
                className="w-full bg-[#18181B] border border-[#27272A] focus:border-zinc-500 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-zinc-500 outline-none transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-white hover:bg-zinc-200 active:scale-[0.98] text-zinc-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50 mt-3"
          >
            {loading ? (
              <span className="animate-pulse">Creando cuenta...</span>
            ) : (
              <>
                <span>Crear cuenta gratis</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer / Switch to Login */}
        <div className="pt-4 border-t border-[#27272A] text-center">
          <p className="text-xs text-zinc-400">
            ¿Ya tienes una cuenta?{' '}
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="text-white font-bold hover:underline cursor-pointer"
            >
              Inicia sesión aquí
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
