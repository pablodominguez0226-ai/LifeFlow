import React, { useState } from 'react';
import {
  GraduationCap,
  Briefcase,
  Compass,
  Dumbbell,
  BookOpen,
  Sparkles,
  CheckCircle2,
  Sliders,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { api } from '../../api/client';
import { cleanStorageExceptUser } from '../../utils/userStorage';

export interface ActiveModulesPanelProps {
  currentUser: any;
  onUserUpdated: (user: any) => void;
  onOpenWorkspaceWizard?: () => void;
}

interface ModuleConfig {
  id: string;
  name: string;
  subtitle: string;
  icon: React.ElementType;
  accentColor: string;
}

const AVAILABLE_MODULES: ModuleConfig[] = [
  {
    id: 'WORK',
    name: 'Trabajo / Proyectos',
    subtitle: 'Bloques de Deep Work, objetivos laborales y tareas profesionales.',
    icon: Briefcase,
    accentColor: '#38bdf8', // sky
  },
  {
    id: 'ACADEMIC',
    name: 'Académico / Exámenes',
    subtitle: 'Materias de facultad, parciales, cálculo de urgencia y syllabus.',
    icon: GraduationCap,
    accentColor: '#a855f7', // purple
  },
  {
    id: 'HOBBIES',
    name: 'Pasatiempos / Recreación',
    subtitle: 'Tiempo protegido para música, arte, gaming y proyectos personales.',
    icon: Compass,
    accentColor: '#f59e0b', // amber
  },
  {
    id: 'FITNESS',
    name: 'Fitness & Salud',
    subtitle: 'Entrenamientos de gimnasio, running y consistencia física.',
    icon: Dumbbell,
    accentColor: '#e50914', // red
  },
  {
    id: 'READING',
    name: 'Lectura de Libros',
    subtitle: 'Biblioteca activa, metas de lectura y hábito de desconexión nocturna.',
    icon: BookOpen,
    accentColor: '#10b981', // emerald
  },
  {
    id: 'TRADING',
    name: 'Cartera, Inversiones & Trading',
    subtitle: 'Liquidez bancaria/cripto, cuentas prop fondeadas y bitácora cuantitativa.',
    icon: TrendingUp,
    accentColor: '#14b8a6', // teal
  },
];

export const ActiveModulesPanel: React.FC<ActiveModulesPanelProps> = ({
  currentUser,
  onUserUpdated,
  onOpenWorkspaceWizard,
}) => {
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const parseModules = (): string[] => {
    if (!currentUser?.enabledModules) return ['HABITS', 'TASKS', 'PLANNER', 'WORK'];
    if (Array.isArray(currentUser.enabledModules)) return currentUser.enabledModules;
    try {
      return JSON.parse(currentUser.enabledModules);
    } catch {
      return ['HABITS', 'TASKS', 'PLANNER', 'WORK'];
    }
  };

  const currentModules = parseModules();

  const handleToggleModule = async (moduleId: string) => {
    try {
      setSaving(true);
      setSuccessMsg(null);

      let nextModules: string[];
      if (currentModules.includes(moduleId)) {
        nextModules = currentModules.filter((m) => m !== moduleId);
      } else {
        nextModules = [...currentModules, moduleId];
      }

      // Asegurar que módulos base siempre existan
      ['HABITS', 'TASKS', 'PLANNER'].forEach((base) => {
        if (!nextModules.includes(base)) nextModules.push(base);
      });

      const res = await api.updateUserModules(nextModules);
      if (res && res.user) {
        localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
        cleanStorageExceptUser(res.user.id);
        onUserUpdated(res.user);
        setSuccessMsg(`Módulo "${AVAILABLE_MODULES.find((m) => m.id === moduleId)?.name}" ${nextModules.includes(moduleId) ? 'activado' : 'desactivado'}.`);
        setTimeout(() => setSuccessMsg(null), 3000);
      }
    } catch (err: any) {
      console.error('Error toggling module:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-[#121215] border border-[#27272A] p-6 rounded-3xl max-w-2xl space-y-6 shadow-xl">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#E50914]" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Mis Módulos Activos
            </h3>
          </div>
          <p className="text-xs text-zinc-400">
            Prende o apaga secciones de LifeFlow para mantener tu interfaz 100% limpia y a tu medida.
          </p>
        </div>

        {onOpenWorkspaceWizard && (
          <button
            onClick={() => {
              cleanStorageExceptUser(currentUser?.id);
              onOpenWorkspaceWizard();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-300 bg-amber-950/30 hover:bg-amber-950/50 border border-amber-500/40 transition-all cursor-pointer shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Lanzar Cuestionario Inicial</span>
          </button>
        )}
      </div>

      {successMsg && (
        <div className="p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Switches de Módulos */}
      <div className="space-y-3">
        {AVAILABLE_MODULES.map((mod) => {
          const isActive = currentModules.includes(mod.id);
          const Icon = mod.icon;

          return (
            <div
              key={mod.id}
              onClick={() => !saving && handleToggleModule(mod.id)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between select-none ${
                isActive
                  ? 'bg-[#18181B] border-zinc-700/80 shadow-sm'
                  : 'bg-[#121215] border-[#27272A] opacity-60 hover:opacity-100 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0 pr-4">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: isActive ? `${mod.accentColor}20` : '#27272a40',
                    color: isActive ? mod.accentColor : '#71717a',
                    border: `1px solid ${isActive ? `${mod.accentColor}40` : '#27272a'}`,
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    {mod.name}
                    {isActive ? (
                      <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-1.5 py-0.2 rounded">
                        ACTIVO
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono text-zinc-500">
                        OCULTO
                      </span>
                    )}
                  </h4>
                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">{mod.subtitle}</p>
                </div>
              </div>

              {/* Switch Visual */}
              <div
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
                  isActive ? 'bg-[#E50914]' : 'bg-zinc-800 border border-zinc-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                    isActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
