import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Key,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  BrainCircuit,
  ExternalLink,
  X,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Check,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';

export interface AiOnboardingWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanApplied?: () => void;
}

interface SuggestedHabit {
  name: string;
  frequency: string;
  category: string;
  reason?: string;
}

interface SuggestedTask {
  title: string;
  system: string;
  priority: string;
}

interface GeneratedPlan {
  mode: 'CUSTOM_KEY' | 'FREE_TIER';
  welcomeTip?: string;
  welcomeSummary?: string;
  suggestedHabits: SuggestedHabit[];
  suggestedTasks: SuggestedTask[];
  productivityTips?: string[];
  tips?: string[];
  [key: string]: any;
}

const ROLE_OPTIONS = [
  'Estudiante Universitario',
  'Programador / IT',
  'Emprendedor / Negocio',
  'Trading / Finanzas',
  'Deportista / Fitness',
  'Freelancer',
];

export const AiOnboardingWizard: React.FC<AiOnboardingWizardProps> = ({
  isOpen,
  onClose,
  onPlanApplied,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['Estudiante Universitario']);
  const [goalsText, setGoalsText] = useState('');

  // BYOK Settings state
  const [showByok, setShowByok] = useState(false);
  const [byokProvider, setByokProvider] = useState<'GEMINI' | 'OPENAI'>('GEMINI');
  const [byokKey, setByokKey] = useState('');
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [freeGenerationsLeft, setFreeGenerationsLeft] = useState(3);
  const [savingKey, setSavingKey] = useState(false);
  const [keySavedMessage, setKeySavedMessage] = useState<string | null>(null);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [plan, setPlan] = useState<GeneratedPlan | null>(null);

  // Selection in Step 2
  const [selectedHabitIndices, setSelectedHabitIndices] = useState<Set<number>>(new Set());
  const [selectedTaskIndices, setSelectedTaskIndices] = useState<Set<number>>(new Set());
  const [isApplying, setIsApplying] = useState(false);

  // Fetch current AI settings on mount / open
  useEffect(() => {
    if (isOpen) {
      loadAiSettings();
    }
  }, [isOpen]);

  const loadAiSettings = async () => {
    try {
      const data = await api.getAiSettings();
      setHasCustomKey(Boolean(data.hasCustomKey));
      setMaskedKey(data.maskedKey);
      setFreeGenerationsLeft(data.freeGenerationsLeft ?? 3);
      if (data.provider === 'OPENAI') {
        setByokProvider('OPENAI');
      } else {
        setByokProvider('GEMINI');
      }
      if (data.profileContext && !goalsText) {
        setGoalsText(data.profileContext);
      }
    } catch (e) {
      console.warn('No se pudo cargar configuración de IA:', e);
    }
  };

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleSaveByok = async () => {
    if (!byokKey.trim() && !hasCustomKey) return;
    try {
      setSavingKey(true);
      setErrorMsg(null);
      await api.updateAiSettings({
        provider: byokProvider,
        apiKey: byokKey.trim() || null,
      });
      setKeySavedMessage('¡API Key guardada con éxito! Modo Ilimitado activado.');
      await loadAiSettings();
      setByokKey('');
      setTimeout(() => setKeySavedMessage(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error guardando clave de IA');
    } finally {
      setSavingKey(false);
    }
  };

  const handleRemoveByok = async () => {
    try {
      setSavingKey(true);
      await api.updateAiSettings({
        provider: null,
        apiKey: null,
      });
      setHasCustomKey(false);
      setMaskedKey(null);
      setKeySavedMessage('Clave eliminada. Vuelves al plan gratuito con cuota.');
      await loadAiSettings();
      setTimeout(() => setKeySavedMessage(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error eliminando clave');
    } finally {
      setSavingKey(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (selectedRoles.length === 0) {
      setErrorMsg('Selecciona al menos un rol o área de interés.');
      return;
    }
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const result = await api.generateOnboardingPlan({
        roleTags: selectedRoles,
        goalsText: goalsText.trim(),
      });

      setPlan(result);
      // Por defecto seleccionar todos los hábitos y tareas
      setSelectedHabitIndices(new Set(result.suggestedHabits.map((_, i) => i)));
      setSelectedTaskIndices(new Set(result.suggestedTasks.map((_, i) => i)));
      setStep(2);
      await loadAiSettings();
    } catch (err: any) {
      if (err.message && err.message.includes('Agotaste tus 3 generaciones')) {
        setErrorMsg('Agotaste tus 3 generaciones gratuitas. Podés conectar tu API Key propia de Google Gemini (100% gratis) u OpenAI para continuar sin límites.');
        setShowByok(true);
      } else {
        setErrorMsg(err.message || 'Error generando plan con IA');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleHabitSelection = (index: number) => {
    setSelectedHabitIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleTaskSelection = (index: number) => {
    setSelectedTaskIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleApplyPlan = async () => {
    if (!plan) return;
    const habitsToApply = plan.suggestedHabits.filter((_, i) => selectedHabitIndices.has(i));
    const tasksToApply = plan.suggestedTasks.filter((_, i) => selectedTaskIndices.has(i));

    try {
      setIsApplying(true);
      setErrorMsg(null);
      await api.applyAiPlan({
        habits: habitsToApply,
        tasks: tasksToApply,
      });

      // Actualizar localStorage para reflejar onboarding completado
      const stored = localStorage.getItem('lifeflow_user');
      if (stored) {
        try {
          const userObj = JSON.parse(stored);
          userObj.hasCompletedOnboarding = true;
          localStorage.setItem('lifeflow_user', JSON.stringify(userObj));
        } catch (_) {}
      }

      if (onPlanApplied) {
        onPlanApplied();
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al aplicar el plan en tu espacio de trabajo');
    } finally {
      setIsApplying(false);
    }
  };

  const handleStartBlank = async () => {
    try {
      setIsApplying(true);
      await api.completeOnboarding({ loadStarterPack: false });
      const stored = localStorage.getItem('lifeflow_user');
      if (stored) {
        try {
          const userObj = JSON.parse(stored);
          userObj.hasCompletedOnboarding = true;
          localStorage.setItem('lifeflow_user', JSON.stringify(userObj));
        } catch (_) {}
      }
      if (onPlanApplied) onPlanApplied();
      onClose();
    } catch (e) {
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 animate-fade-in overflow-y-auto">
      <div className="bg-[#161b22] border border-[#30363d] rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl relative overflow-hidden flex flex-col my-auto max-h-[90vh]">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-red-600/10 rounded-full blur-3xl pointer-events-none -z-0" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none -z-0" />

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#30363d] relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#e50914] to-[#ff7b72] flex items-center justify-center text-white shadow-lg shadow-[#e50914]/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  Asistente de Ideas & Onboarding IA
                </h2>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#e50914]/20 border border-[#e50914]/40 text-[#ff7b72]">
                  Híbrido + BYOK
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Paso {step} de 2 · {step === 1 ? 'Perfil y Motor IA' : 'Propuesta a Medida'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Container (Scrollable) */}
        <div className="py-5 overflow-y-auto pr-1 flex-1 relative z-10 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-500/40 flex items-start gap-2.5 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMsg}</div>
            </div>
          )}

          {keySavedMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex items-start gap-2.5 text-xs text-emerald-200">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1">{keySavedMessage}</div>
            </div>
          )}

          {/* STEP 1: CONFIGURACIÓN DE PERFIL Y MOTOR IA */}
          {step === 1 && (
            <div className="space-y-5">
              {/* Chips de Selección de Rol */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center justify-between">
                  <span>¿Cuál es tu rol o enfoque principal?</span>
                  <span className="text-[11px] text-zinc-500 font-normal">Podés elegir varios</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {ROLE_OPTIONS.map((role) => {
                    const isSelected = selectedRoles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[#e50914] border-[#e50914] text-white shadow-md shadow-[#e50914]/20'
                            : 'bg-[#0d1117] border-[#30363d] text-zinc-300 hover:border-zinc-500 hover:text-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 inline mr-1 -mt-0.5" />}
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Textarea de Objetivos */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center justify-between">
                  <span>¿Qué querés organizar o lograr este mes?</span>
                  <span className="text-[11px] text-zinc-500 font-normal">Opcional pero recomendado</span>
                </label>
                <textarea
                  value={goalsText}
                  onChange={(e) => setGoalsText(e.target.value)}
                  placeholder="Ej: Quiero preparar 2 exámenes de la facu, ir al gimnasio 4 veces por semana, leer 1 libro y avanzar en el MVP de mi software..."
                  rows={3}
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-2xl p-3.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#e50914] transition-colors resize-none"
                />
              </div>

              {/* Caja Colapsable BYOK (Bring Your Own Key) */}
              <div className="rounded-2xl border border-[#30363d] bg-[#0d1117] overflow-hidden transition-all">
                <div
                  onClick={() => setShowByok(!showByok)}
                  className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-[#161b22] transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      <Key className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        <span>Potenciar IA (Opcional - BYOK)</span>
                        {hasCustomKey ? (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                            🟢 IA Ilimitada Activa ({maskedKey})
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
                            ⚡ Plan Gratuito ({freeGenerationsLeft} usos)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Conectá tu API Key de Gemini u OpenAI para planes ilimitados y profundos.
                      </p>
                    </div>
                  </div>
                  <div className="text-zinc-400">
                    {showByok ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>

                {showByok && (
                  <div className="p-4 border-t border-[#30363d] bg-[#161b22]/70 space-y-3.5">
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      LifeFlow no almacena tus claves con terceros. Al conectar tu API Key propia, las consultas se ejecutan directamente contra tu cuenta con cuota gratuita de Google AI Studio o tu plan de OpenAI.
                    </p>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="flex rounded-xl bg-[#0d1117] p-1 border border-[#30363d] text-xs">
                        <button
                          type="button"
                          onClick={() => setByokProvider('GEMINI')}
                          className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                            byokProvider === 'GEMINI'
                              ? 'bg-[#e50914] text-white shadow'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          Google Gemini (Gratis)
                        </button>
                        <button
                          type="button"
                          onClick={() => setByokProvider('OPENAI')}
                          className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                            byokProvider === 'OPENAI'
                              ? 'bg-emerald-600 text-white shadow'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          OpenAI
                        </button>
                      </div>

                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="password"
                          value={byokKey}
                          onChange={(e) => setByokKey(e.target.value)}
                          placeholder={
                            hasCustomKey
                              ? `Guardada: ${maskedKey || '••••'}`
                              : byokProvider === 'GEMINI'
                              ? 'Pegá tu Gemini API Key (AIzaSy...)'
                              : 'Pegá tu OpenAI Key (sk-...)'
                          }
                          className="flex-1 bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#e50914]"
                        />

                        <button
                          type="button"
                          disabled={savingKey || (!byokKey.trim() && !hasCustomKey)}
                          onClick={handleSaveByok}
                          className="px-3.5 py-2 rounded-xl bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-xs font-bold text-white transition-all disabled:opacity-40 cursor-pointer"
                        >
                          {savingKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Guardar'}
                        </button>

                        {hasCustomKey && (
                          <button
                            type="button"
                            disabled={savingKey}
                            onClick={handleRemoveByok}
                            className="px-2.5 py-2 rounded-xl bg-red-950/40 hover:bg-red-900/50 border border-red-500/30 text-[11px] font-bold text-red-300 transition-all cursor-pointer"
                            title="Quitar clave guardada"
                          >
                            Eliminar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1">
                      <span>¿No tenés una API Key?</span>
                      <a
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#ff7b72] hover:text-[#e50914] font-semibold flex items-center gap-1 underline underline-offset-2"
                      >
                        <span>Obtener clave gratis en Google AI Studio</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: PROPUESTA SELECCIONABLE */}
          {step === 2 && plan && (
            <div className="space-y-5 animate-fade-in">
              {/* Badge & Welcome Tip */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0d1117] to-[#1e1518] border border-[#30363d] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#ff7b72] flex items-center gap-1.5">
                    <BrainCircuit className="w-3.5 h-3.5" /> Diagnóstico Personalizado
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#e50914]/20 border border-[#e50914]/40 text-zinc-300">
                    {plan.mode === 'CUSTOM_KEY' ? '🚀 BYOK Ilimitado' : '⚡ Modo Gratuito'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed italic">
                  "{plan.welcomeTip}"
                </p>
              </div>

              {/* Hábitos Sugeridos con Checkboxes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    Hábitos Sugeridos ({selectedHabitIndices.size} seleccionados)
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedHabitIndices.size === plan.suggestedHabits.length) {
                        setSelectedHabitIndices(new Set());
                      } else {
                        setSelectedHabitIndices(new Set(plan.suggestedHabits.map((_, i) => i)));
                      }
                    }}
                    className="text-[11px] text-[#ff7b72] hover:underline cursor-pointer"
                  >
                    {selectedHabitIndices.size === plan.suggestedHabits.length
                      ? 'Deseleccionar todos'
                      : 'Seleccionar todos'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {plan.suggestedHabits.map((habit, idx) => {
                    const isSelected = selectedHabitIndices.has(idx);
                    return (
                      <div
                        key={idx}
                        onClick={() => toggleHabitSelection(idx)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'bg-[#0d1117] border-[#e50914]/50 text-white'
                            : 'bg-[#0d1117]/50 border-[#30363d]/50 text-zinc-400 opacity-60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // handled by parent onClick
                          className="mt-1 rounded border-zinc-600 text-[#e50914] focus:ring-[#e50914] cursor-pointer"
                        />
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white">{habit.name}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                              {habit.frequency === 'DAILY' ? 'Diario' : 'Días de semana'}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-950/40 text-red-300 border border-red-900/50">
                              {habit.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400">{habit.reason}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tareas de Kanban Sugeridas */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    Tareas para Kanban Inicial ({selectedTaskIndices.size} seleccionadas)
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedTaskIndices.size === plan.suggestedTasks.length) {
                        setSelectedTaskIndices(new Set());
                      } else {
                        setSelectedTaskIndices(new Set(plan.suggestedTasks.map((_, i) => i)));
                      }
                    }}
                    className="text-[11px] text-[#ff7b72] hover:underline cursor-pointer"
                  >
                    {selectedTaskIndices.size === plan.suggestedTasks.length
                      ? 'Deseleccionar todas'
                      : 'Seleccionar todas'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {plan.suggestedTasks.map((task, idx) => {
                    const isSelected = selectedTaskIndices.has(idx);
                    return (
                      <div
                        key={idx}
                        onClick={() => toggleTaskSelection(idx)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'bg-[#0d1117] border-emerald-500/40 text-white'
                            : 'bg-[#0d1117]/50 border-[#30363d]/50 text-zinc-400 opacity-60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="mt-1 rounded border-zinc-600 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                        />
                        <div className="flex-1 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-white">{task.title}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                              {task.system}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/40 text-amber-300 border border-amber-900/50">
                              {task.priority === 'URGENT_IMPORTANT' ? 'Urgente' : 'Importante'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tips Estratégicos */}
              {plan.productivityTips && plan.productivityTips.length > 0 && (
                <div className="p-4 rounded-2xl bg-[#0d1117] border border-[#30363d] space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" /> Tips Estratégicos de Productividad
                  </h4>
                  <ul className="space-y-1.5 text-xs text-zinc-300 list-disc list-inside">
                    {plan.productivityTips.map((tip, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="pt-4 border-t border-[#30363d] flex flex-col sm:flex-row items-center justify-between gap-3 relative z-10">
          {step === 1 ? (
            <button
              type="button"
              onClick={handleStartBlank}
              disabled={isGenerating || isApplying}
              className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer py-1"
            >
              Prefiero empezar completamente en blanco
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep(1)}
              disabled={isApplying}
              className="px-4 py-2.5 rounded-xl bg-[#21262d] hover:bg-[#30363d] text-zinc-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Modificar Perfil</span>
            </button>
          )}

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {step === 1 ? (
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGeneratePlan}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#e50914] hover:bg-[#b80710] text-white text-xs font-black shadow-lg shadow-[#e50914]/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Diseñando Plan Personalizado...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generar Plan con IA</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={isApplying || (selectedHabitIndices.size === 0 && selectedTaskIndices.size === 0)}
                onClick={handleApplyPlan}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#e50914] to-emerald-600 hover:opacity-95 text-white text-xs font-black shadow-lg shadow-[#e50914]/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
              >
                {isApplying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Aplicando a tu espacio...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Aplicar a mi espacio de trabajo</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AiOnboardingWizard;
