import React, { useState, useEffect, useMemo } from 'react';
import { api, type HabitItem } from '../../api/client';
import {
  Flame,
  CheckCircle2,
  Activity,
  Calendar,
  Sparkles,
  TrendingUp,
  RefreshCw,
  Sun,
  LineChart,
  BookOpen,
  Dumbbell,
  Laptop,
  Check,
  Snowflake,
  Plus,
  Pencil,
  Trash2,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { HabitHeatmap, type HeatmapDay } from '../../components/habits/HabitHeatmap';
import { StreakFreezeModal } from '../../components/habits/StreakFreezeModal';
import { HabitFormModal } from '../../components/habits/HabitFormModal';
import {
  getArgentinaParts,
  getArgentinaTodayStr,
  getArgentinaWeekMondayStr,
  addDaysToDateStr,
} from '../../utils/argentinaDate';

interface HabitWeekDay {
  dayOfWeek: number;
  date: string;
  isTarget: boolean;
  completed: boolean;
  isFrozen?: boolean;
}

interface HabitMatrixRow {
  id: string;
  key: string;
  name: string;
  category: string;
  frequency?: 'DAILY' | 'WEEKDAYS' | 'CUSTOM';
  preferredTime?: string | null;
  durationMinutes?: number;
  streakDays: number;
  currentStreak?: number;
  hasFixedRoutine?: boolean;
  targetDays: number[];
  weekDays: HabitWeekDay[];
}

interface HabitsOverviewData {
  activeHabitsCount: number;
  todayCompletedCount: number;
  todayTotalCount: number;
  maxStreakDays: number;
  weeklyConsistency: number;
  checkInToday: Array<{ key: string; name: string; completed: boolean }>;
  matrix: HabitMatrixRow[];
  habits?: HabitItem[];
}

const DAY_SHORT_MAP: Record<number, string> = {
  1: 'L',
  2: 'M',
  3: 'M',
  4: 'J',
  5: 'V',
  6: 'S',
  0: 'D',
};

function formatFrequencyLabel(habit: HabitItem): string {
  if (habit.frequency === 'DAILY' || habit.targetDays.length === 7) return 'Todos los días';
  if (
    habit.frequency === 'WEEKDAYS' ||
    (habit.targetDays.length === 5 && [1, 2, 3, 4, 5].every((d, i) => habit.targetDays[i] === d))
  ) {
    return 'Lunes a Viernes';
  }
  const ordered = [1, 2, 3, 4, 5, 6, 0].filter((d) => habit.targetDays.includes(d));
  return ordered.map((d) => DAY_SHORT_MAP[d]).join(' · ');
}

function getCategoryLabel(category: string): string {
  switch (category) {
    case 'PERSONAL':
      return 'Hábito General';
    case 'FITNESS':
    case 'GYM':
      return 'Salud / Fitness';
    case 'READING':
      return 'Lectura';
    case 'ACADEMIC':
    case 'ESTUDIO':
      return 'Estudio';
    case 'WORK':
      return 'Trabajo / Trading';
    case 'TRADING':
      return 'Trading';
    case 'PROJECTS':
      return 'Proyectos';
    case 'HOBBIES':
      return 'Pasatiempos';
    case 'REST':
      return 'Descanso';
    default:
      return category;
  }
}

export const HabitosPage: React.FC = () => {
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [overview, setOverview] = useState<HabitsOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});
  const [filterMode, setFilterMode] = useState<'ALL' | 'TODAY'>('ALL');

  // Heatmap & Streak Freeze states
  const [heatmapData, setHeatmapData] = useState<HeatmapDay[]>([]);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [isFreezeModalOpen, setIsFreezeModalOpen] = useState(false);
  const [freezeInitialDate, setFreezeInitialDate] = useState<string | undefined>(undefined);

  // Modal Crear / Editar Hábito
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [habitToEdit, setHabitToEdit] = useState<HabitItem | null>(null);

  // Confirmación inline de eliminación
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [removeFromPlanner, setRemoveFromPlanner] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadHeatmap = async () => {
    try {
      setHeatmapLoading(true);
      const res = await api.getHabitsHeatmap(180);
      if (Array.isArray(res)) {
        setHeatmapData(res);
      }
    } catch (err) {
      console.error('Error al cargar heatmap de consistencia:', err);
    } finally {
      setHeatmapLoading(false);
    }
  };

  const loadData = async (showLoadingSpinner = true) => {
    try {
      if (showLoadingSpinner) setLoading(true);
      else setSyncing(true);

      const [habitsList, overviewRes] = await Promise.all([
        api.getHabits(),
        api.getHabitsOverview().catch(() => null),
      ]);

      if (Array.isArray(habitsList)) {
        setHabits(habitsList);
      } else if (overviewRes?.habits) {
        setHabits(overviewRes.habits);
      }

      if (overviewRes) {
        setOverview(overviewRes);
      }
    } catch (err) {
      console.error('Error al cargar hábitos:', err);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadData();
    loadHeatmap();
  }, []);

  // Toggle habit optimistically (today or specific date in weekly matrix)
  const handleToggleHabit = async (habit: { id: string; key: string }, dateStr?: string) => {
    const argParts = getArgentinaParts();
    const todayStr = argParts.dateStr;
    const effectiveDate = dateStr || todayStr;
    const isTodayToggle = effectiveDate === todayStr;

    const toggleLockKey = `${habit.id}_${effectiveDate}`;
    setTogglingIds((prev) => ({ ...prev, [toggleLockKey]: true }));

    const prevHabits = JSON.parse(JSON.stringify(habits)) as HabitItem[];
    const prevOverview = overview ? (JSON.parse(JSON.stringify(overview)) as HabitsOverviewData) : null;

    // Optimistic update for habit cards
    if (isTodayToggle) {
      setHabits((curr) =>
        curr.map((h) => {
          if (h.id !== habit.id && h.key !== habit.key) return h;
          const nextCompleted = !h.completedToday;
          const nextStreak = nextCompleted
            ? (h.currentStreak || 0) + 1
            : Math.max(0, (h.currentStreak || 0) - 1);
          return {
            ...h,
            completedToday: nextCompleted,
            currentStreak: nextStreak,
            streakDays: nextStreak,
            last7Days: h.last7Days?.map((d) =>
              d.date === todayStr ? { ...d, completed: nextCompleted } : d
            ),
          };
        })
      );
    }

    // Optimistic update for weekly matrix & overview counters
    if (overview) {
      const updatedMatrix = overview.matrix.map((row) => {
        if (row.id !== habit.id && row.key !== habit.key) return row;
        return {
          ...row,
          weekDays: row.weekDays.map((wd) =>
            wd.date === effectiveDate ? { ...wd, completed: !wd.completed } : wd
          ),
        };
      });

      const updatedCheckIn = isTodayToggle
        ? overview.checkInToday.map((item) =>
            item.key === habit.key ? { ...item, completed: !item.completed } : item
          )
        : overview.checkInToday;

      setOverview({
        ...overview,
        checkInToday: updatedCheckIn,
        todayCompletedCount: updatedCheckIn.filter((i) => i.completed).length,
        matrix: updatedMatrix,
      });
    }

    try {
      await api.toggleHabitById(habit.id, effectiveDate);
      await loadData(false);
      loadHeatmap();
    } catch (err) {
      console.error('Error al persistir toggle de hábito:', err);
      setHabits(prevHabits);
      if (prevOverview) setOverview(prevOverview);
    } finally {
      setTogglingIds((prev) => ({ ...prev, [toggleLockKey]: false }));
    }
  };

  const handleOpenCreateModal = () => {
    setHabitToEdit(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (habit: HabitItem) => {
    setHabitToEdit(habit);
    setIsFormModalOpen(true);
  };

  const handleStartDelete = (habit: HabitItem) => {
    setConfirmDeleteId(habit.id);
    setRemoveFromPlanner(Boolean(habit.hasFixedRoutine));
  };

  const handleConfirmDelete = async (habitId: string) => {
    try {
      setDeletingId(habitId);
      await api.deleteHabit(habitId, removeFromPlanner);
      setConfirmDeleteId(null);
      await loadData(false);
      loadHeatmap();
    } catch (err) {
      console.error('Error al eliminar hábito:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'PERSONAL':
        return 'text-sky-400 border-sky-500/20 bg-sky-500/10';
      case 'PROJECTS':
      case 'TRADING':
        return 'text-amber-400 border-amber-500/20 bg-amber-500/10';
      case 'FITNESS':
      case 'GYM':
        return 'text-emerald-400 border-emerald-500/20 bg-emerald-500/10';
      case 'READING':
        return 'text-purple-400 border-purple-500/20 bg-purple-500/10';
      case 'ACADEMIC':
      case 'ESTUDIO':
        return 'text-indigo-400 border-indigo-500/20 bg-indigo-500/10';
      case 'WORK':
        return 'text-blue-400 border-blue-500/20 bg-blue-500/10';
      case 'HOBBIES':
        return 'text-rose-400 border-rose-500/20 bg-rose-500/10';
      default:
        return 'text-zinc-400 border-zinc-700 bg-zinc-800/40';
    }
  };

  const getHabitIcon = (key: string, category?: string) => {
    const cat = (category || '').toUpperCase();
    if (cat === 'FITNESS' || key.includes('gym') || key.includes('running')) {
      return <Dumbbell className="w-4 h-4 text-rose-400" />;
    }
    if (cat === 'READING' || key.includes('reading') || key.includes('lectura')) {
      return <BookOpen className="w-4 h-4 text-purple-400" />;
    }
    if (cat === 'TRADING' || key.includes('trading')) {
      return <LineChart className="w-4 h-4 text-emerald-400" />;
    }
    if (cat === 'WORK' || cat === 'PROJECTS' || key.includes('dev')) {
      return <Laptop className="w-4 h-4 text-blue-400" />;
    }
    if (key.includes('wake') || key.includes('despert')) {
      return <Sun className="w-4 h-4 text-amber-400" />;
    }
    return <Activity className="w-4 h-4 text-sky-400" />;
  };

  // Day columns metadata calculadas dinámicamente en America/Argentina/Mendoza (UTC-3)
  const argToday = getArgentinaParts();
  const currentDayOfWeek = argToday.dayOfWeek;
  const mondayStr = getArgentinaWeekMondayStr(new Date(), false);

  const daysInfo = [
    { label: 'L', full: 'Lun', dayOfWeek: 1, offset: 0 },
    { label: 'M', full: 'Mar', dayOfWeek: 2, offset: 1 },
    { label: 'M', full: 'Mié', dayOfWeek: 3, offset: 2 },
    { label: 'J', full: 'Jue', dayOfWeek: 4, offset: 3 },
    { label: 'V', full: 'Vie', dayOfWeek: 5, offset: 4 },
    { label: 'S', full: 'Sáb', dayOfWeek: 6, offset: 5 },
    { label: 'D', full: 'Dom', dayOfWeek: 0, offset: 6 },
  ];

  const weekColumns = daysInfo.map((d) => {
    const curStr = addDaysToDateStr(mondayStr, d.offset);
    const [, m, day] = curStr.split('-').map(Number);
    return {
      label: d.label,
      full: d.full,
      date: `${day}/${m}`,
      isoDate: curStr,
      dayOfWeek: d.dayOfWeek,
      isToday: d.dayOfWeek === currentDayOfWeek,
    };
  });

  const weekStartStr = weekColumns[0]?.date || '';
  const weekEndStr = weekColumns[6]?.date || '';
  const todayFullStr = weekColumns.find((c) => c.isToday)?.full || 'Hoy';
  const todayHeaderDate = `${argToday.day}/${argToday.month}`;

  const todayScheduledHabits = useMemo(
    () => habits.filter((h) => h.targetDays.length === 0 || h.targetDays.includes(currentDayOfWeek)),
    [habits, currentDayOfWeek]
  );

  const displayedHabits = filterMode === 'TODAY' ? todayScheduledHabits : habits;

  // Derived metrics directly synced with live habits state
  const activeHabitsCount = habits.length;
  const todayTotalCount = todayScheduledHabits.length;
  const todayCompletedCount = todayScheduledHabits.filter((h) => h.completedToday).length;
  const maxStreakDays =
    habits.length > 0 ? Math.max(...habits.map((h) => h.currentStreak ?? h.streakDays ?? 0), 0) : 0;
  const weeklyConsistency =
    todayTotalCount > 0
      ? Math.round((todayCompletedCount / todayTotalCount) * 100)
      : overview?.weeklyConsistency ?? 0;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-zinc-400">
        <RefreshCw className="w-7 h-7 animate-spin text-emerald-500" />
        <p className="text-sm font-medium">Sincronizando hábitos y matriz semanal...</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-fade-in text-white">
      {/* Header Title & Principal Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[#27272A]/80">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Gestión de Hábitos
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              UTC-3 Argentina
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Tracking de disciplina diaria, consistencia matemática y matriz de rendimiento semanal.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold transition-all shadow-[0_0_15px_rgba(16,185,129,0.25)] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Nuevo Hábito</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFreezeInitialDate(getArgentinaTodayStr());
              setIsFreezeModalOpen(true);
            }}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
            title="Congelar racha por viajes o descansos"
          >
            <Snowflake className="w-3.5 h-3.5 text-sky-400" />
            <span>Congelar Día</span>
          </button>

          <button
            type="button"
            onClick={() => {
              loadData(false);
              loadHeatmap();
            }}
            disabled={syncing}
            className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#121215] border border-[#27272A] hover:border-zinc-600 text-xs font-medium text-zinc-300 hover:text-white transition-all shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-emerald-400' : 'text-zinc-400'}`} />
            <span>{syncing ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>
      </div>

      {/* 1. LAS 4 MÉTRICAS SUPERIORES */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 relative overflow-hidden shadow-sm hover:border-zinc-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              Hábitos Activos
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {activeHabitsCount}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1">Definidos en tu cuenta</p>
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 relative overflow-hidden shadow-sm hover:border-zinc-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              Completados Hoy
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {`${todayCompletedCount} / ${todayTotalCount}`}
            </div>
            <div className="w-full bg-[#18181B] rounded-full h-1.5 mt-2 overflow-hidden border border-zinc-800">
              <div
                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
                style={{
                  width: `${todayTotalCount > 0 ? Math.min(100, Math.round((todayCompletedCount / todayTotalCount) * 100)) : 0}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 relative overflow-hidden shadow-sm hover:border-zinc-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              Racha Máxima
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight">
              {`${maxStreakDays} ${maxStreakDays === 1 ? 'día' : 'días'}`}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1">Récord activo en UTC-3</p>
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 relative overflow-hidden shadow-sm hover:border-zinc-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              Cumplimiento Hoy
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-purple-400 tracking-tight">
              {`${weeklyConsistency}%`}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1">Objetivo diario completado</p>
          </div>
        </div>
      </section>

      {/* 2. MIS HÁBITOS & CHECK-IN DIARIO (CRUD + Optimistic Check + Rachas) */}
      <section className="bg-[#121215] border border-[#27272A] rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              Check-In de Hoy ({todayFullStr} {todayHeaderDate})
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {habits.length > 0 && (
              <div className="inline-flex rounded-xl bg-[#18181B] border border-[#27272A] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setFilterMode('ALL')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                    filterMode === 'ALL' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Todos ({habits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('TODAY')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                    filterMode === 'TODAY' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Para hoy ({todayScheduledHabits.length})
                </button>
              </div>
            )}
          </div>
        </div>

        {habits.length === 0 ? (
          <div className="p-8 sm:p-10 rounded-2xl bg-[#0d1117] border border-dashed border-[#27272A] text-center space-y-3">
            <Activity className="w-9 h-9 text-zinc-600 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-zinc-200">Aún no tienes hábitos creados</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Crea tu primer hábito para comenzar a registrar tu disciplina diaria, rachas y mapa de consistencia.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold transition-all shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Crear mi primer hábito</span>
            </button>
          </div>
        ) : displayedHabits.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#0d1117] border border-dashed border-[#27272A] text-center space-y-2">
            <p className="text-xs font-bold text-zinc-300">No hay hábitos programados para hoy</p>
            <p className="text-[11px] text-zinc-500">
              Cambia a la pestaña "Todos" para ver, editar o completar tus hábitos de otros días.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 pt-1">
            {displayedHabits.map((habit) => {
              const isCompleted = habit.completedToday;
              const isScheduledToday =
                habit.targetDays.length === 0 || habit.targetDays.includes(currentDayOfWeek);
              const streakCount = habit.currentStreak ?? habit.streakDays ?? 0;
              const isPendingToggle = Boolean(togglingIds[`${habit.id}_${argToday.dateStr}`]);
              const isConfirmingDelete = confirmDeleteId === habit.id;

              return (
                <div
                  key={habit.id}
                  className={`flex flex-col justify-between p-4 rounded-2xl border transition-all duration-200 gap-3 ${
                    isCompleted
                      ? 'bg-emerald-500/10 border-emerald-500/35 shadow-[0_0_16px_rgba(16,185,129,0.1)]'
                      : 'bg-[#18181B] border-[#27272A] hover:border-zinc-600'
                  }`}
                >
                  {/* Top row: Icon + Name + Actions */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                          isCompleted
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                            : 'bg-[#121215] border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {getHabitIcon(habit.key, habit.category)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-white leading-snug break-words">
                            {habit.name}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getCategoryColor(
                              habit.category
                            )}`}
                          >
                            {getCategoryLabel(habit.category)}
                          </span>

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-400 font-bold text-[10px]">
                            <Flame className="w-3 h-3 fill-amber-400/30" />
                            <span>
                              {streakCount} {streakCount === 1 ? 'día' : 'días'}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Edit & Delete Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(habit)}
                        title="Editar hábito"
                        aria-label={`Editar ${habit.name}`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isConfirmingDelete ? setConfirmDeleteId(null) : handleStartDelete(habit)
                        }
                        title="Eliminar hábito"
                        aria-label={`Eliminar ${habit.name}`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Metadata row: Frequency, Duration, Preferred Time, 7-day dots */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-zinc-300">
                        {formatFrequencyLabel(habit)}
                      </span>
                      {habit.durationMinutes > 0 && (
                        <span className="inline-flex items-center gap-1 text-zinc-400 font-mono text-[10px]">
                          <Clock className="w-3 h-3" />
                          {habit.durationMinutes}m
                        </span>
                      )}
                      {habit.preferredTime && (
                        <span className="text-zinc-500 font-mono text-[10px]">
                          @{habit.preferredTime}
                        </span>
                      )}
                      {!isScheduledToday && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                          Descanso hoy
                        </span>
                      )}
                    </div>

                    {/* Mini 7-day indicator */}
                    {habit.last7Days && habit.last7Days.length > 0 && (
                      <div className="flex items-center gap-1" title="Últimos 7 días (UTC-3)">
                        {habit.last7Days.map((d) => (
                          <span
                            key={d.date}
                            title={`${d.date}: ${d.completed ? 'Completado' : d.isFrozen ? 'Congelado' : 'Pendiente'}`}
                            className={`w-2 h-2 rounded-full ${
                              d.completed
                                ? 'bg-emerald-400'
                                : d.isFrozen
                                ? 'bg-sky-400'
                                : d.isTarget
                                ? 'bg-zinc-700'
                                : 'bg-zinc-800/70'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Inline Delete Confirmation OR Main Check Button */}
                  {isConfirmingDelete ? (
                    <div className="p-3 rounded-xl bg-red-950/30 border border-red-800/50 space-y-2.5 animate-in fade-in duration-150">
                      <div className="flex items-center gap-2 text-xs font-bold text-red-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
                        <span>¿Eliminar "{habit.name}" y su historial?</span>
                      </div>

                      <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={removeFromPlanner}
                          onChange={(e) => setRemoveFromPlanner(e.target.checked)}
                          className="rounded border-zinc-600 accent-red-500 cursor-pointer"
                        />
                        <span>Quitar también de Horarios Fijos (Planificador)</span>
                      </label>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deletingId === habit.id}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(habit.id)}
                          disabled={deletingId === habit.id}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-red-600 hover:bg-red-500 text-white cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === habit.id ? 'Eliminando...' : 'Sí, eliminar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleHabit(habit)}
                      disabled={isPendingToggle}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none active:scale-[0.99] ${
                        isCompleted
                          ? 'bg-emerald-500 border-emerald-400 text-black shadow-sm'
                          : 'bg-[#121215] border-[#27272A] text-zinc-200 hover:border-emerald-500/50 hover:text-white'
                      }`}
                    >
                      <span>{isCompleted ? 'Completado Hoy' : 'Marcar como completado hoy'}</span>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          isCompleted
                            ? 'bg-black/15 border-black/30 text-black'
                            : 'bg-zinc-900 border-zinc-700 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. CONSISTENCIA & MAPA DE ACTIVIDAD (Heatmap interactivo estilo GitHub) */}
      <HabitHeatmap
        data={heatmapData}
        loading={heatmapLoading}
        onSelectDay={(selectedDate) => {
          setFreezeInitialDate(selectedDate);
          setIsFreezeModalOpen(true);
        }}
        onOpenFreezeModal={() => {
          setFreezeInitialDate(getArgentinaTodayStr());
          setIsFreezeModalOpen(true);
        }}
      />

      {/* 4. TABLA MATRIZ: SEMANA ACTUAL */}
      <section className="bg-[#121215] border border-[#27272A] rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              Semana del {weekStartStr} al {weekEndStr}
            </h2>
          </div>
          <span className="text-xs text-zinc-400">
            Matriz completa de cumplimiento y días objetivo programados
          </span>
        </div>

        {(overview?.matrix || []).length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#27272A] text-zinc-400">
                  <th className="py-3 px-4 font-semibold">Hábito</th>
                  <th className="py-3 px-3 font-semibold">Categoría</th>
                  <th className="py-3 px-3 font-semibold text-center">Racha</th>
                  {weekColumns.map((col) => (
                    <th
                      key={col.dayOfWeek}
                      className={`py-3 px-2 text-center font-bold transition-colors ${
                        col.isToday
                          ? 'text-emerald-400 bg-emerald-500/5 rounded-t-lg border-x border-[#27272A]/50'
                          : 'text-zinc-400'
                      }`}
                    >
                      <div>{col.label}</div>
                      <div className="text-[10px] font-normal text-zinc-500">{col.date}</div>
                    </th>
                  ))}
                  <th className="py-3 px-3 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]/50 font-medium">
                {(overview?.matrix || []).map((row) => {
                  const fullHabit = habits.find((h) => h.id === row.id);
                  const streak = fullHabit?.currentStreak ?? row.currentStreak ?? row.streakDays ?? 0;
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#18181B]/50 transition-colors group"
                    >
                      <td className="py-3 px-4 text-white">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-[#18181B] border border-zinc-800 flex items-center justify-center shrink-0">
                            {getHabitIcon(row.key, row.category)}
                          </div>
                          <span className="font-semibold text-zinc-200 group-hover:text-white transition-colors">
                            {row.name}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider whitespace-nowrap ${getCategoryColor(
                            row.category
                          )}`}
                        >
                          {getCategoryLabel(row.category)}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 font-bold text-[11px] whitespace-nowrap">
                          <Flame className="w-3 h-3 fill-amber-400/30" />
                          <span>{streak}d</span>
                        </div>
                      </td>

                      {weekColumns.map((col) => {
                        const dayItem = row.weekDays.find((wd) => wd.dayOfWeek === col.dayOfWeek);
                        const isTarget = dayItem ? dayItem.isTarget : row.targetDays.includes(col.dayOfWeek);
                        const isCompleted = dayItem ? dayItem.completed : false;
                        const dateStr = dayItem ? dayItem.date : col.isoDate;

                        return (
                          <td
                            key={col.dayOfWeek}
                            className={`py-3 px-2 text-center align-middle ${
                              col.isToday ? 'bg-emerald-500/5 border-x border-[#27272A]/50' : ''
                            }`}
                          >
                            {isTarget ? (
                              <button
                                type="button"
                                onClick={() => handleToggleHabit({ id: row.id, key: row.key }, dateStr)}
                                title={isCompleted ? 'Completado - Click para alternar' : 'Pendiente - Click para marcar'}
                                className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center transition-all cursor-pointer border ${
                                  isCompleted
                                    ? 'bg-emerald-500 border-emerald-400 text-black shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                                    : 'bg-[#18181B] border-zinc-700 hover:border-zinc-500 text-transparent hover:text-zinc-500'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </button>
                            ) : (
                              <span className="text-zinc-600 font-mono select-none text-base">-</span>
                            )}
                          </td>
                        );
                      })}

                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {fullHabit && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(fullHabit)}
                                title="Editar hábito"
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleStartDelete(fullHabit);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                title="Eliminar hábito"
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 rounded-2xl bg-[#0d1117] border border-dashed border-[#27272A] text-center space-y-2">
            <Calendar className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-300">Matriz semanal vacía</p>
            <p className="text-xs text-zinc-500">Los hábitos que agregues aparecerán aquí con su seguimiento día a día.</p>
          </div>
        )}
      </section>

      {/* Modal Reutilizable: Crear / Editar Hábito */}
      <HabitFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setHabitToEdit(null);
        }}
        habitToEdit={habitToEdit}
        onSuccess={async () => {
          await loadData(false);
          loadHeatmap();
        }}
      />

      {/* Modal de Streak Freeze */}
      <StreakFreezeModal
        isOpen={isFreezeModalOpen}
        onClose={() => setIsFreezeModalOpen(false)}
        onSuccess={() => {
          loadData(false);
          loadHeatmap();
        }}
        initialDate={freezeInitialDate}
      />
    </div>
  );
};

export default HabitosPage;
