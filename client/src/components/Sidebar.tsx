import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  Heart,
  BookOpen,
  LogOut,
  Sparkles,
  Zap,
  ShieldCheck,
  GraduationCap,
  Smartphone,
  HelpCircle,
  Settings,
  Plus,
  Folder,
  Wallet,
} from 'lucide-react';
import { Logo } from './common/Logo';
import type { CustomModule } from '../api/client';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  currentUser?: any;
  onLogout?: () => void;
  onOpenGuide?: () => void;
  onOpenAiAssistant?: () => void;
  customModules?: CustomModule[];
  onOpenCreateCustomModule?: () => void;
  onOpenModuleRequest?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  currentUser,
  onLogout,
  onOpenGuide,
  onOpenAiAssistant,
  customModules = [],
  onOpenCreateCustomModule,
  onOpenModuleRequest,
}) => {
  const isAdmin = currentUser?.email === 'pablodominguez0226@gmail.com' || currentUser?.role === 'ADMIN';
  const isPro = currentUser?.plan === 'PRO' || isAdmin;

  // Analizar módulos activos del usuario
  let userModules: string[] = ['HABITS', 'TASKS', 'PLANNER'];
  try {
    if (currentUser?.enabledModules) {
      userModules = typeof currentUser.enabledModules === 'string'
        ? JSON.parse(currentUser.enabledModules)
        : currentUser.enabledModules;
    }
  } catch (e) {
    // ignore
  }

  const hasAcademic = userModules.includes('ACADEMIC');
  const hasReading = userModules.includes('READING');

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ...(hasAcademic ? [{ id: 'academic', label: 'Académico', icon: GraduationCap }] : []),
    { id: 'habits', label: 'Hábitos', icon: Heart },
    ...(hasReading ? [{ id: 'readings', label: 'Lectura', icon: BookOpen }] : []),
    { id: 'cartera', label: 'Cartera & Trading', icon: Wallet },
    { id: 'calendar', label: 'Calendario', icon: Calendar },
    { id: 'settings', label: 'Configuración', icon: Settings },
    ...(isAdmin ? [{ id: 'admin-subscriptions', label: 'Panel de Suscripciones', icon: ShieldCheck }] : []),
  ];

  const getInitials = (name?: string) => {
    if (!name) return 'LF';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <aside className="hidden md:flex w-64 bg-[#09090B] border-r border-[#27272A] flex-col justify-between p-4 h-screen sticky top-0 select-none z-30 shrink-0">
      <div>
        {/* Brand Logo */}
        <div className="flex items-center gap-2.5 px-3 py-4 mb-6">
          <Logo size={32} showText textClassName="text-xl font-extrabold text-white" />
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            const isSpecialAdminItem = item.id === 'admin-subscriptions';

            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all duration-150 cursor-pointer ${
                  isActive
                    ? isSpecialAdminItem
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                      : 'bg-[#18181B] text-white border border-[#27272A] shadow-sm'
                    : isSpecialAdminItem
                    ? 'text-zinc-400 hover:text-amber-300 hover:bg-[#121215] border border-transparent'
                    : 'text-zinc-400 hover:text-white hover:bg-[#121215] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <Icon className={`w-4 h-4 ${
                    isActive
                      ? isSpecialAdminItem ? 'text-amber-400' : 'text-white'
                      : isSpecialAdminItem ? 'text-zinc-500' : 'text-zinc-400'
                  }`} />
                  <span>{item.label}</span>
                </div>

                {isSpecialAdminItem && (
                  <span className="text-[9px] font-mono font-bold bg-amber-400/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-400/30">
                    ADMIN
                  </span>
                )}
              </button>
            );
          })}

          {(!hasReading || !hasAcademic) && (
            <button
              onClick={() => onSelectTab('settings')}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 mt-2 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-300 hover:bg-[#121215] border border-dashed border-[#27272A] transition-all cursor-pointer"
              title="Configurar y activar módulos"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Agregar módulo</span>
            </button>
          )}
        </nav>

        {/* Sección de Módulos Personalizados */}
        <div className="mt-5 pt-4 border-t border-[#27272A]/70">
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[10px] font-mono font-bold tracking-wider text-zinc-500 uppercase">
              Mis Módulos
            </span>
            {onOpenCreateCustomModule && (
              <button
                type="button"
                onClick={onOpenCreateCustomModule}
                className="p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Crear nuevo módulo personalizado"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="space-y-1 max-h-[160px] overflow-y-auto pr-1">
            {customModules && customModules.length > 0 ? (
              customModules.map((mod) => {
                const isActive = currentTab === `custom-module-${mod.id}`;
                return (
                  <button
                    key={mod.id}
                    onClick={() => onSelectTab(`custom-module-${mod.id}`)}
                    className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#18181B] text-white border border-[#27272A] shadow-sm'
                        : 'text-zinc-400 hover:text-white hover:bg-[#121215] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: mod.color || '#3b82f6' }}
                      />
                      <span className="truncate">{mod.name}</span>
                    </div>
                    {mod._count?.items !== undefined && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0 ml-1">
                        {mod._count.items}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={onOpenCreateCustomModule}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-medium text-zinc-500 hover:text-zinc-300 hover:bg-[#121215] border border-dashed border-[#27272A] transition-all cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>+ Diseñar módulo</span>
              </button>
            )}

            {/* Pedir función o módulo al Admin */}
            {onOpenModuleRequest && (
              <button
                type="button"
                onClick={onOpenModuleRequest}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-medium text-purple-400/90 hover:text-purple-300 hover:bg-purple-950/20 transition-all cursor-pointer mt-1"
                title="Pedir una función o módulo a medida al Administrador"
              >
                <Sparkles className="w-3 h-3 text-purple-400 shrink-0" />
                <span className="truncate">Pedir módulo al Admin</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer Area: User Card, Upgrade to Pro, Logout */}
      <div className="pt-4 border-t border-[#27272A] space-y-2.5">
        {/* Asistente de Ideas IA (BYOK) */}
        <button
          onClick={onOpenAiAssistant}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold text-purple-300 bg-purple-950/20 hover:bg-purple-950/40 border border-purple-500/30 hover:border-purple-500/50 transition-all cursor-pointer shadow-sm"
          title="Asistente de Ideas IA & BYOK"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span className="font-bold">✨ Asistente de Ideas IA</span>
          </div>
          <span className="text-[9px] font-mono font-bold bg-purple-500/20 text-purple-200 px-1.5 py-0.5 rounded border border-purple-500/30">
            BYOK
          </span>
        </button>

        {/* Botón / Enlace a "Mejorar a Pro" (/suscripcion) */}
        {!isPro ? (
          <button
            onClick={() => onSelectTab('subscription')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'subscription'
                ? 'bg-[#E50914] text-white shadow-lg'
                : 'bg-[#E50914]/15 hover:bg-[#E50914]/25 text-[#E50914] hover:text-white border border-[#E50914]/30'
            }`}
            title="Mejorar a Plan PRO"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Mejorar a Pro</span>
            </div>
            <span className="text-[10px] font-mono font-bold bg-[#E50914] text-white px-1.5 py-0.5 rounded shadow-sm">
              PRO
            </span>
          </button>
        ) : (
          <button
            onClick={() => onSelectTab('subscription')}
            className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              currentTab === 'subscription'
                ? 'bg-[#18181B] text-white border border-[#27272A]'
                : 'text-zinc-300 hover:text-white bg-[#121215]/60 hover:bg-[#121215] border border-[#27272A]/50 hover:border-[#27272A]'
            }`}
            title="Administrar suscripción"
          >
            <div className="flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span>Suscripción</span>
            </div>
            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800/60 uppercase">
              PRO
            </span>
          </button>
        )}

        {/* User Card */}
        <div className="px-2.5 py-2 rounded-xl bg-[#121215] border border-[#27272A]/70">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-zinc-800 border border-[#27272A] flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0">
                <span className="text-zinc-200">{getInitials(currentUser?.name || currentUser?.email)}</span>
              </div>
              <div className="text-left min-w-0">
                <p className="text-xs font-bold text-white leading-tight truncate">
                  {currentUser?.name || currentUser?.email || 'Usuario'}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full ${
                      isPro ? 'bg-emerald-400' : 'bg-zinc-500'
                    }`}
                  />
                  <span className="text-[10px] text-zinc-400 font-mono font-semibold">
                    Plan {isPro ? 'PRO' : 'FREE'}
                  </span>
                </div>
              </div>
            </div>

            {/* Badge de ADMIN para usuarios autorizados */}
            {isAdmin && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-black tracking-wider uppercase bg-amber-400/20 text-amber-300 border border-amber-400/50 shadow-[0_0_8px_rgba(251,191,36,0.3)] shrink-0">
                ADMIN
              </span>
            )}
          </div>
        </div>

        {/* Botón Discreto Guía de uso */}
        <button
          onClick={onOpenGuide}
          className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white hover:bg-[#18181B] rounded-xl transition-colors cursor-pointer border border-transparent hover:border-[#27272A]"
          title="Ver Guía de Uso interactiva"
        >
          <div className="flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5 text-zinc-400" />
            <span>? Guía de uso</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono">Tour</span>
        </button>

        {/* Botón Cerrar Sesión */}
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-red-950/20 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-red-900/30"
        >
          <LogOut className="w-3.5 h-3.5 text-zinc-500" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
