import React, { useState, useEffect } from 'react';
import { Snowflake, Calendar, X, Shield, Sparkles, Check } from 'lucide-react';
import { api } from '../../api/client';
import { getArgentinaTodayStr } from '../../utils/argentinaDate';

interface StreakFreezeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialDate?: string;
}

const PRESET_REASONS = [
  'Descanso Programado',
  'Viaje Personal / Familiar',
  'Feriado / Fin de Semana Largo',
  'Recuperación de Salud',
  'Estudio Exclusivo para Parcial',
];

export const StreakFreezeModal: React.FC<StreakFreezeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialDate,
}) => {
  const [date, setDate] = useState<string>(() => {
    return initialDate || getArgentinaTodayStr();
  });
  const [reason, setReason] = useState<string>('Descanso Programado');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDate) {
      setDate(initialDate);
    } else {
      setDate(getArgentinaTodayStr());
    }
  }, [initialDate, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      setError('Por favor selecciona una fecha válida.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await api.freezeStreakDay({
        date,
        reason: reason.trim() || 'Streak Freeze Programado',
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Error al congelar racha:', err);
      setError(err.message || 'Error al congelar el día.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-[#121215] border border-[#27272A] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between bg-[#18181B]/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Snowflake className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Congelar Día (Streak Freeze)
              </h3>
              <p className="text-[11px] text-zinc-400">
                Protege tus rachas durante viajes o descansos
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#27272A] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs">
              {error}
            </div>
          )}

          {/* Info Banner */}
          <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] flex items-start gap-2.5 text-zinc-300">
            <Shield className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed text-[11px] text-zinc-400">
              Al congelar una fecha, tus hábitos de ese día quedan marcados como{' '}
              <strong className="text-sky-300">Descanso Protegido</strong> y el contador de días consecutivos{' '}
              <strong className="text-white">NO se reinicia a cero</strong>.
            </p>
          </div>

          {/* Date Picker */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Fecha a Congelar
            </label>
            <div className="relative">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-500 transition-colors"
                required
              />
            </div>
          </div>

          {/* Reason Input */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Motivo o Justificación
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Descanso Programado, Feriado..."
              className="w-full bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500 transition-colors"
              required
            />

            {/* Quick Reason Pills */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`text-[10px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                    reason === preset
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 font-semibold'
                      : 'bg-[#18181B] text-zinc-400 border-[#27272A] hover:text-zinc-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#18181B] text-zinc-400 hover:text-white border border-[#27272A] hover:border-zinc-600 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-all shadow-[0_0_15px_rgba(56,189,248,0.25)] cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Congelando...</span>
                </>
              ) : (
                <>
                  <Snowflake className="w-3.5 h-3.5" />
                  <span>Confirmar Congelamiento</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
