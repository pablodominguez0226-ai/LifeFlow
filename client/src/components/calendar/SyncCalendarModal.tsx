import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Download,
  Copy,
  Check,
  X,
  ExternalLink,
  Sparkles,
  Info,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { getStoredToken, api } from '../../api/client';

interface SyncCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToSubscription?: () => void;
}

export const SyncCalendarModal: React.FC<SyncCalendarModalProps> = ({
  isOpen,
  onClose,
  onNavigateToSubscription,
}) => {
  const [copied, setCopied] = useState(false);
  const [userPlan, setUserPlan] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      api.getMe().then((res) => {
        if (res?.user?.plan) {
          setUserPlan(res.user.plan);
        }
      }).catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // URL del feed con token de autenticación para clientes de calendario externos (Google Calendar / Apple Calendar)
  const token = getStoredToken();
  const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
  const origin = window.location.origin;
  const webcalUrl = `${origin.replace('http', 'webcal')}/api/calendar/feed.ics${tokenQuery}`;
  const httpsUrl = `${origin}/api/calendar/feed.ics${tokenQuery}`;

  const isPro = userPlan === 'PRO';

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = '/api/calendar/feed.ics';
    link.setAttribute('download', 'lifeflow-agenda.ics');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-[#121215] border border-[#27272A] rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#27272A] shrink-0 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#18181B] border border-[#27272A] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Sincronización con Google Calendar
              </h3>
              <p className="text-xs text-zinc-400">
                Feed en vivo iCalendar (.ics) sincronizado con LifeFlow Scheduler
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-[#18181B] transition-colors cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PRO Requirement Notice if Free */}
        {!isPro && userPlan && (
          <div className="mx-5 sm:mx-6 mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>La sincronización en vivo requiere el plan PRO ($3 USD/mes).</span>
            </div>
            {onNavigateToSubscription && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToSubscription();
                }}
                className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold rounded-lg text-[11px] shrink-0 cursor-pointer"
              >
                Activar PRO &rarr;
              </button>
            )}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Feed URL & Copy Action */}
          <div className="p-4 bg-[#18181B] border border-[#27272A] rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                  Enlace de Suscripción en Tiempo Real
                </h4>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#09090B] text-emerald-400 border border-emerald-900/50 font-bold">
                Feed RFC 5545
              </span>
            </div>

            <p className="text-xs text-zinc-400">
              Usa esta dirección para suscribirte. Google Calendar actualizará tus exámenes, cursadas, bloques de estudio y trading automáticamente cada pocas horas.
            </p>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={webcalUrl}
                  className="flex-1 bg-[#09090B] border border-[#27272A] rounded-xl px-3 py-2 text-xs text-zinc-200 font-mono select-all focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <button
                  onClick={() => handleCopy(webcalUrl)}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm ${
                    copied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white hover:bg-[#E4E4E7] text-zinc-950'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>¡Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar enlace del calendario</span>
                    </>
                  )}
                </button>

                <a
                  href="https://calendar.google.com/calendar/r/settings/addbyurl"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#121215] hover:bg-[#27272A] text-zinc-300 hover:text-white rounded-xl text-xs font-semibold border border-[#27272A] transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Google Calendar</span>
                </a>
              </div>
            </div>
          </div>

          {/* Guía Visual Rápida en 3 Pasos */}
          <div className="p-4 bg-[#18181B] border border-[#27272A] rounded-xl space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-zinc-400" />
              Guía Rápida de Configuración (3 pasos)
            </h4>

            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-3 p-2.5 rounded-lg bg-[#09090B]/60 border border-[#27272A]">
                <div className="w-6 h-6 rounded-full bg-[#18181B] border border-[#27272A] flex items-center justify-center font-bold text-white shrink-0 text-[11px]">
                  1
                </div>
                <div className="text-zinc-300 pt-0.5">
                  Abrir <strong className="text-white">Google Calendar</strong> en navegador o dispositivo móvil.
                </div>
              </div>

              <div className="flex items-start gap-3 p-2.5 rounded-lg bg-[#09090B]/60 border border-[#27272A]">
                <div className="w-6 h-6 rounded-full bg-[#18181B] border border-[#27272A] flex items-center justify-center font-bold text-white shrink-0 text-[11px]">
                  2
                </div>
                <div className="text-zinc-300 pt-0.5">
                  Ir al panel lateral izquierdo a <strong className="text-white">"Otros calendarios" (+)</strong> &rarr; seleccionar <strong className="text-white">"Desde URL"</strong>.
                </div>
              </div>

              <div className="flex items-start gap-3 p-2.5 rounded-lg bg-[#09090B]/60 border border-[#27272A]">
                <div className="w-6 h-6 rounded-full bg-[#18181B] border border-[#27272A] flex items-center justify-center font-bold text-white shrink-0 text-[11px]">
                  3
                </div>
                <div className="text-zinc-300 pt-0.5">
                  Pegar el enlace y activar <strong className="text-white">"Hacer que el calendario sea accesible públicamente"</strong> (para permitir la lectura de los eventos).
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-zinc-400 pt-1">
              <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <span>
                Los eventos incluyen alertas visuales para exámenes 🚨, cursadas 🏛️, estudio 📚, trading 📈 y gym ⚡.
              </span>
            </div>
          </div>

          {/* Descarga Manual Alternativa */}
          <div className="p-3 bg-[#18181B]/50 border border-[#27272A] rounded-xl flex items-center justify-between">
            <div className="text-xs text-zinc-400">
              ¿Prefieres una copia estática única?
            </div>
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#121215] text-zinc-300 border border-[#27272A] hover:text-white hover:border-zinc-500 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-zinc-400" />
              <span>Descargar .ics</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 sm:px-6 py-3 border-t border-[#27272A] bg-[#121215] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-[#18181B] hover:border-zinc-500 text-zinc-300 rounded-xl text-xs font-semibold border border-[#27272A] hover:text-white transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
