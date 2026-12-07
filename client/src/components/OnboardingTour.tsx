import React, { useState } from 'react';
import {
  Sparkles,
  Flame,
  BookOpen,
  Calendar,
  Send,
  ArrowRight,
  ArrowLeft,
  X,
  CheckCircle2,
  Snowflake,
  ShieldCheck,
  Zap,
  HelpCircle,
  Clock,
  Layers,
} from 'lucide-react';
import { api } from '../api/client';

export interface OnboardingTourProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: (starterPackLoaded: boolean) => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  isOpen,
  onClose,
  onComplete,
}) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const totalSteps = 4;

  if (!isOpen) return null;

  const handleFinish = async (loadStarterPack: boolean) => {
    try {
      setLoading(true);
      await api.completeOnboarding({ loadStarterPack });
      onComplete(loadStarterPack);
    } catch (err) {
      console.error('Error completando onboarding:', err);
      // Aún si falla la red, cerramos el tour y notificamos al padre
      onComplete(loadStarterPack);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
      <div className="bg-[#161b22] border border-[#30363d] rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[520px]">
        {/* Subtle Ambient Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-red-600/10 rounded-full blur-3xl pointer-events-none -z-0" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-emerald-600/5 rounded-full blur-3xl pointer-events-none -z-0" />

        {/* Top Header: Progress Bar & Close Button */}
        <div>
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#30363d]">
            <div className="flex items-center gap-2">
              <span className="flex items-center justify-center w-7 h-7 rounded-xl bg-[#e50914]/20 border border-[#e50914]/40 text-[#e50914] text-xs font-bold font-mono">
                {currentStep}/{totalSteps}
              </span>
              <span className="text-xs font-black tracking-wider uppercase text-zinc-400">
                Guía de Inicio LifeFlow
              </span>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
              title="Cerrar guía"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Progress Indicator Bar */}
          <div className="w-full bg-[#0d1117] h-1.5 rounded-full mt-4 overflow-hidden border border-[#30363d]">
            <div
              className="h-full bg-gradient-to-r from-[#e50914] via-[#ff7b72] to-emerald-400 transition-all duration-300"
              style={{ width: `${(currentStep / totalSteps) * 100}%` }}
            />
          </div>
        </div>

        {/* Step Content */}
        <div className="py-6 flex-1 flex flex-col justify-center">
          {currentStep === 1 && (
            <div className="space-y-4 animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-[#e50914]/15 border border-[#e50914]/30 flex items-center justify-center text-[#ff7b72] shadow-lg shadow-[#e50914]/10">
                <Sparkles className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#ff7b72]">
                  Paso 1 · Visión General
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  Bienvenido a LifeFlow
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Tu sistema operativo personal para alto rendimiento. Diseñado para centralizar
                  hábitos, agenda, lecturas y foco universitario o profesional sin saltar entre
                  múltiples aplicaciones desconectadas.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-[#0d1117] border border-[#30363d] space-y-1">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Cero Fricción
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Tu cuenta empieza limpia y privada, con aislamiento total de datos.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0d1117] border border-[#30363d] space-y-1">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" /> Todo en Uno
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Hábitos, libros, Pomodoros dinámicos y agenda unificada.
                  </p>
                </div>
              </div>
            </div>
          )}

          {currentStep === 2 && (
            <div className="space-y-4 animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-lg shadow-emerald-500/10">
                <Flame className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  Paso 2 · Hábitos y Disciplina
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  Hábitos y Consistencia Matemática
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Construye consistencia día a día. Marca tus hábitos con un solo toque, mantén tus
                  rachas activas y monitorea tu historial en el mapa de calor tipo GitHub.
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0d1117] border border-[#30363d]">
                  <Snowflake className="w-5 h-5 text-sky-400 shrink-0" />
                  <div>
                    <h4 className="text-xs font-bold text-white">Freeze Streak (Congelar Racha)</h4>
                    <p className="text-[11px] text-zinc-400">
                      ¿Viaje, descanso o imprevisto? Congela el día sin perder tus rachas acumuladas.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0d1117] border border-[#30363d]">
                  <Flame className="w-5 h-5 text-[#e50914] shrink-0" />
                  <div>
                    <h4 className="text-xs font-bold text-white">Check-in optimista</h4>
                    <p className="text-[11px] text-zinc-400">
                      Tus cambios se reflejan al instante con validación en servidor.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {currentStep === 3 && (
            <div className="space-y-4 animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shadow-lg shadow-sky-500/10">
                <Layers className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-400">
                  Paso 3 · Planificación y Conocimiento
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  Agenda, Estudio y Proyectos
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Gestiona tus semanas completas con bloques de tiempo protegidos. Planifica
                  entrenamientos, añade exámenes críticos y lleva el progreso de tus lecturas.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-[#0d1117] border border-[#30363d] space-y-1">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-400" /> Calendario Flexible
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Sincronización semanal, vista horaria y protección de horas de sueño.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#0d1117] border border-[#30363d] space-y-1">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-purple-400" /> Biblioteca Activa
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Registra páginas leídas, calcula tiempo restante y gestiona tu lista en cola.
                  </p>
                </div>
              </div>
            </div>
          )}

          {currentStep === 4 && (
            <div className="space-y-4 animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/10">
                <Send className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400">
                  Paso 4 · Automatización
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  Automatización Pro (Telegram & Calendar)
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Conecta con <span className="font-mono text-amber-300 font-bold">@LifeFlowwBot</span> en
                  Telegram para recibir briefings matutinos, marcar hábitos con un clic y capturar
                  tareas por comando de voz o texto desde tu móvil.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#0d1117] to-[#1a1517] border border-[#30363d] space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="flex items-center gap-2">
                    <Send className="w-3.5 h-3.5 text-sky-400" /> Telegram Sync Activo
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40">
                    @LifeFlowwBot
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Escribe <span className="font-mono text-zinc-300">/start</span> en Telegram y vincula
                  tu código de usuario para recibir recordatorios inteligentes.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Navigation Buttons */}
        <div className="pt-4 border-t border-[#30363d] flex flex-col sm:flex-row items-center justify-between gap-3">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((s) => s - 1)}
              disabled={loading}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#21262d] hover:bg-[#30363d] text-zinc-300 hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>
          ) : (
            <div className="hidden sm:block" />
          )}

          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-2.5">
            {currentStep < totalSteps ? (
              <button
                type="button"
                onClick={() => setCurrentStep((s) => s + 1)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#e50914] hover:bg-[#b80710] text-white text-xs font-black shadow-lg shadow-[#e50914]/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleFinish(true)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] hover:border-zinc-500 text-zinc-200 hover:text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Cargando...' : 'Cargar 2 ejemplos para probar'}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleFinish(false)}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#e50914] hover:bg-[#b80710] text-white text-xs font-black shadow-lg shadow-[#e50914]/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Empezar desde cero</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export default OnboardingTour;
