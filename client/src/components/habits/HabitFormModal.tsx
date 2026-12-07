import React, { useState, useEffect } from 'react';
import { Sparkles, X, Clock, Calendar, AlertCircle, Check, Flame } from 'lucide-react';
import { api, type HabitItem } from '../../api/client';

interface HabitFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  habitToEdit?: HabitItem | null;
  onSuccess: () => void | Promise<void>;
}

const CATEGORY_OPTIONS = [
  { value: 'PERSONAL', label: 'Hábito General' },
  { value: 'FITNESS', label: 'Salud / Fitness' },
  { value: 'READING', label: 'Lectura' },
  { value: 'ACADEMIC', label: 'Estudio' },
  { value: 'WORK', label: 'Trabajo / Trading' },
];

const EXTRA_CATEGORY_LABELS: Record<string, string> = {
  TRADING: 'Trading / Inversiones',
  PROJECTS: 'Proyectos',
  HOBBIES: 'Pasatiempos',
  REST: 'Descanso / Bienestar',
};

const WEEK_DAYS_ORDER = [
  { value: 1, short: 'L', label: 'Lunes' },
  { value: 2, short: 'M', label: 'Martes' },
  { value: 3, short: 'M', label: 'Miércoles' },
  { value: 4, short: 'J', label: 'Jueves' },
  { value: 5, short: 'V', label: 'Viernes' },
  { value: 6, short: 'S', label: 'Sábado' },
  { value: 0, short: 'D', label: 'Domingo' },
];

const DURATION_OPTIONS = [
  { value: 0, label: '0 min (Solo check diario)' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '60 min' },
  { value: 90, label: '90 min' },
];

function inferFrequencyFromDays(days: number[]): 'DAILY' | 'WEEKDAYS' | 'CUSTOM' {
  const sorted = Array.from(new Set(days)).sort((a, b) => a - b);
  if (sorted.length === 7) return 'DAILY';
  if (sorted.length === 5 && [1, 2, 3, 4, 5].every((d, i) => sorted[i] === d)) return 'WEEKDAYS';
  return 'CUSTOM';
}

export const HabitFormModal: React.FC<HabitFormModalProps> = ({
  isOpen,
  onClose,
  habitToEdit,
  onSuccess,
}) => {
  const isEditing = Boolean(habitToEdit?.id);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('PERSONAL');
  const [frequency, setFrequency] = useState<'DAILY' | 'WEEKDAYS' | 'CUSTOM'>('DAILY');
  const [targetDays, setTargetDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [durationMinutes, setDurationMinutes] = useState<number>(0);
  const [preferredTime, setPreferredTime] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (habitToEdit) {
      setName(habitToEdit.name || '');
      setCategory(habitToEdit.category || 'PERSONAL');
      const days =
        Array.isArray(habitToEdit.targetDays) && habitToEdit.targetDays.length > 0
          ? habitToEdit.targetDays
          : [0, 1, 2, 3, 4, 5, 6];
      setTargetDays(days);
      setFrequency(habitToEdit.frequency || inferFrequencyFromDays(days));
      setDurationMinutes(Number(habitToEdit.durationMinutes ?? 0));
      const pTime = habitToEdit.preferredTime || '';
      setPreferredTime(/^\d{2}:\d{2}$/.test(pTime) ? pTime : '');
    } else {
      setName('');
      setCategory('PERSONAL');
      setFrequency('DAILY');
      setTargetDays([0, 1, 2, 3, 4, 5, 6]);
      setDurationMinutes(0);
      setPreferredTime('');
    }
  }, [isOpen, habitToEdit]);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: 'DAILY' | 'WEEKDAYS') => {
    setFrequency(preset);
    if (preset === 'DAILY') {
      setTargetDays([0, 1, 2, 3, 4, 5, 6]);
    } else {
      setTargetDays([1, 2, 3, 4, 5]);
    }
  };

  const handleToggleDay = (dayVal: number) => {
    setTargetDays((prev) => {
      const exists = prev.includes(dayVal);
      if (exists && prev.length === 1) {
        return prev; // Mantener al menos 1 día activo
      }
      const next = exists ? prev.filter((d) => d !== dayVal) : [...prev, dayVal];
      const sorted = Array.from(new Set(next)).sort((a, b) => a - b);
      setFrequency(inferFrequencyFromDays(sorted));
      return sorted;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('El nombre del hábito es obligatorio.');
      return;
    }
    if (targetDays.length === 0) {
      setError('Selecciona al menos un día de la semana.');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const payload = {
        name: trimmed,
        category,
        frequency,
        targetDays,
        durationMinutes: Number(durationMinutes) || 0,
        preferredTime: preferredTime.trim() ? preferredTime.trim() : null,
      };

      if (isEditing && habitToEdit) {
        await api.updateHabit(habitToEdit.id, payload);
      } else {
        await api.createHabit(payload);
      }

      await onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el hábito.');
    } finally {
      setSaving(false);
    }
  };

  const hasExtraCategory = category in EXTRA_CATEGORY_LABELS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-[#121215] border border-[#27272A] rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                {isEditing ? 'Editar Hábito' : 'Nuevo Hábito'}
              </h3>
              <p className="text-[11px] text-zinc-400">
                {isEditing
                  ? 'Modifica frecuencia, horario o duración sin perder tu racha'
                  : 'Define tu hábito diario o semanal con tracking en UTC-3'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-700/60 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Nombre */}
            <div>
              <label className="text-xs font-semibold text-zinc-300 block mb-1.5">
                Nombre del hábito *
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder='Ej: "Leer 30 min", "Entrenar tren superior", "Meditar"...'
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181B] border border-[#27272A] text-white text-xs sm:text-sm placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
              />
            </div>

            {/* Categoría */}
            <div>
              <label className="text-xs font-semibold text-zinc-300 block mb-1.5">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181B] border border-[#27272A] text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-500 transition-colors"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {hasExtraCategory && (
                  <option value={category}>{EXTRA_CATEGORY_LABELS[category]}</option>
                )}
              </select>
            </div>

            {/* Frecuencia */}
            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#18181B]/70 border border-[#27272A]">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Frecuencia</span>
                </label>
                <span className="text-[10px] font-mono text-zinc-400">
                  {targetDays.length} {targetDays.length === 1 ? 'día/sem' : 'días/sem'}
                </span>
              </div>

              {/* Botones rápidos */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectPreset('DAILY')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    frequency === 'DAILY'
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#121215] border-[#27272A] text-zinc-400 hover:text-white'
                  }`}
                >
                  Todos los días
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPreset('WEEKDAYS')}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    frequency === 'WEEKDAYS'
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#121215] border-[#27272A] text-zinc-400 hover:text-white'
                  }`}
                >
                  Lunes a Viernes
                </button>
              </div>

              {/* Selector individual L M M J V S D */}
              <div className="grid grid-cols-7 gap-1.5 pt-1">
                {WEEK_DAYS_ORDER.map((day) => {
                  const selected = targetDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      title={day.label}
                      onClick={() => handleToggleDay(day.value)}
                      className={`h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center ${
                        selected
                          ? 'bg-emerald-500 border-emerald-400 text-black shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                          : 'bg-[#121215] border-[#27272A] text-zinc-400 hover:border-zinc-500 hover:text-white'
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duración estimada & Hora preferida (opcional) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-zinc-300 block mb-1.5">
                  Duración estimada (opcional)
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181B] border border-[#27272A] text-white text-xs focus:outline-none focus:border-emerald-500 transition-colors"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                  {!DURATION_OPTIONS.some((o) => o.value === durationMinutes) && (
                    <option value={durationMinutes}>{durationMinutes} min</option>
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-300 flex items-center justify-between mb-1.5">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Hora preferida (opcional)</span>
                  </span>
                  {preferredTime && (
                    <button
                      type="button"
                      onClick={() => setPreferredTime('')}
                      className="text-[10px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </label>
                <input
                  type="time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#18181B] border border-[#27272A] text-white text-xs font-mono focus:outline-none focus:border-emerald-500 [color-scheme:dark]"
                />
              </div>
            </div>

            {isEditing && habitToEdit && (
              <div className="flex items-center gap-2 text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-xl">
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Racha actual conservada: <strong>{habitToEdit.currentStreak ?? habitToEdit.streakDays ?? 0} días</strong>
                </span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#121215] flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>{saving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Crear Hábito'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
