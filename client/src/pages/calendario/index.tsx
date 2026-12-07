import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Moon,
  RotateCw,
  Plus,
  X,
  Filter,
} from 'lucide-react';
import { addDays, format, isSameDay, isToday, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { api, fetchApi } from '../../api/client';
import { SyncCalendarModal } from '../../components/calendar/SyncCalendarModal';
import { getArgentinaWeekMondayStr } from '../../utils/argentinaDate';

export interface CalendarSlot {
  id: string;
  title: string;
  category: string;
  subject: string | null;
  start: string;
  end: string;
  startTime?: string;
  endTime?: string;
  status: string;
  isAutoSlot?: boolean;
}

interface CalendarioPageProps {
  onOpenReplan?: (taskId: string) => void;
  onOpenNewActivity?: () => void;
  onOpenWeeklyGenerator?: () => void;
  onOpenSundayRitual?: (nextMondayStr?: string) => void;
  onOpenWorkspaceWizard?: () => void;
  onOpenSync?: () => void;
}

export const CalendarioPage: React.FC<CalendarioPageProps> = ({
  onOpenReplan,
  onOpenNewActivity,
  onOpenWeeklyGenerator,
  onOpenSundayRitual,
  onOpenWorkspaceWizard,
  onOpenSync,
}) => {
  const [currentMonday, setCurrentMonday] = useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [slots, setSlots] = useState<CalendarSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<CalendarSlot | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [sundayRitual, setSundayRitual] = useState<any | null>(null);

  const daysOfWeek = useMemo(
    () => [0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(currentMonday, offset)),
    [currentMonday]
  );

  // Helper seguro para parsear fechas y prevenir "Invalid Date"
  const safeParseDate = (dateVal: any): Date | null => {
    if (!dateVal) return null;
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? null : d;
  };

  const loadCalendarData = async () => {
    try {
      setLoading(true);
      const startIso = currentMonday.toISOString();
      const endIso = addDays(currentMonday, 7).toISOString();

      let fetchedSlots: CalendarSlot[] = [];

      // 1. Consultar GET /api/calendar para el rango de la semana seleccionada (incluye sundayRitual)
      try {
        const calData = await api.getCalendar(startIso, endIso);
        if (calData?.sundayRitual) {
          setSundayRitual(calData.sundayRitual);
        }
        const rawCalSlots =
          calData?.slots ||
          calData?.weeklySlots ||
          (Array.isArray(calData) ? calData : []);
        if (Array.isArray(rawCalSlots) && rawCalSlots.length > 0) {
          fetchedSlots = rawCalSlots;
        }
      } catch (err) {
        console.warn('api.getCalendar fallback', err);
      }

      // 2. Fallback a GET /api/planner/current-week si la semana no trajo slots
      if (fetchedSlots.length === 0) {
        try {
          const weekData = await api.getCurrentWeek();
          const rawWeekSlots =
            weekData?.slots ||
            weekData?.weeklySlots ||
            (Array.isArray(weekData) ? weekData : []);
          if (Array.isArray(rawWeekSlots) && rawWeekSlots.length > 0) {
            fetchedSlots = rawWeekSlots;
          }
        } catch (err) {
          console.warn('api.getCurrentWeek fallback', err);
        }
      }

      // 3. Fallback a /api/dashboard si aún está vacío
      if (fetchedSlots.length === 0) {
        try {
          const dashData = await api.getDashboard();
          if (dashData?.sundayRitual) {
            setSundayRitual(dashData.sundayRitual);
          }
          const rawDashSlots =
            dashData?.slots ||
            dashData?.weeklySlots ||
            dashData?.todayAgenda ||
            (Array.isArray(dashData) ? dashData : []);
          if (Array.isArray(rawDashSlots)) {
            fetchedSlots = rawDashSlots;
          }
        } catch (err) {
          console.warn('api.getDashboard fallback', err);
        }
      }

      // Sanitizar la lista de slots asegurando null-safety
      const sanitized = (fetchedSlots || []).map((slot: any) => ({
        id: String(slot.id || `slot-${Math.random()}`),
        title: String(slot.title || 'Actividad Planificada'),
        category: String(slot.category || 'PERSONAL'),
        subject: slot.subject ? String(slot.subject) : null,
        start: slot.start || slot.startTime || new Date().toISOString(),
        end: slot.end || slot.endTime || new Date().toISOString(),
        status: String(slot.status || 'PENDING'),
        isAutoSlot: Boolean(slot.isAutoSlot),
      }));

      setSlots(sanitized);
    } catch (err) {
      console.error('Error cargando slots del calendario:', err);
      setSlots([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalendarData();
  }, [currentMonday]);

  // Detectar enlace directo desde Telegram (?ritual=domingo) para abrir el Ritual Dominical
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('ritual') === 'domingo') {
      const nextMonday = getArgentinaWeekMondayStr(new Date(), true);
      if (onOpenSundayRitual) {
        onOpenSundayRitual(nextMonday);
      } else if (onOpenWeeklyGenerator) {
        onOpenWeeklyGenerator();
      }
      window.history.replaceState({}, '', '/calendario');
    }
  }, []);

  const handlePrevWeek = () => {
    setCurrentMonday((prev) => addDays(prev, -7));
  };

  const handleNextWeek = () => {
    setCurrentMonday((prev) => addDays(prev, 7));
  };

  const handleCurrentWeek = () => {
    setCurrentMonday(startOfWeek(new Date(), { weekStartsOn: 1 }));
  };

  const handleToggleComplete = async (slot: CalendarSlot) => {
    try {
      const isCompleted = slot.status === 'COMPLETED' || slot.status === 'COMPLETADO';
      const newStatus = isCompleted ? 'PENDING' : 'COMPLETED';

      // Mutación optimista local
      setSlots((prev) =>
        prev.map((s) => (s.id === slot.id ? { ...s, status: newStatus } : s))
      );
      if (selectedSlot?.id === slot.id) {
        setSelectedSlot((prev) => (prev ? { ...prev, status: newStatus } : null));
      }

      await fetchApi(`/calendar/block/${slot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      }).catch(() => {});
    } catch (err) {
      console.error('Error al alternar estado de slot:', err);
    }
  };

  // Filtrado por categoría
  const filteredSlots = useMemo(() => {
    if (categoryFilter === 'ALL') return slots;
    return slots.filter((slot) => {
      const cat = slot.category?.toUpperCase();
      if (categoryFilter === 'ACADEMIA' || categoryFilter === 'ACADEMIC') {
        return cat === 'ACADEMIC' || cat === 'ACADEMIC_CLASS' || cat === 'STUDY_DEEP' || cat === 'ACADEMIA';
      }
      if (categoryFilter === 'DEPORTE' || categoryFilter === 'FITNESS') {
        return cat === 'FITNESS' || cat === 'GYM' || cat === 'DEPORTE';
      }
      if (categoryFilter === 'PROJECTS') {
        return cat === 'PROJECTS';
      }
      if (categoryFilter === 'TRADING') {
        return cat === 'TRADING';
      }
      if (categoryFilter === 'WORK') {
        return cat === 'WORK' || cat === 'TRABAJO';
      }
      if (categoryFilter === 'HOBBIES') {
        return cat === 'HOBBIES' || cat === 'PASATIEMPO';
      }
      return cat === categoryFilter;
    });
  }, [slots, categoryFilter]);

  // Formateador seguro de horarios HH:mm
  const formatSlotTime = (slot: CalendarSlot): string => {
    const sDate = safeParseDate(slot.start || slot.startTime);
    const eDate = safeParseDate(slot.end || slot.endTime);
    const startStr = sDate ? format(sDate, 'HH:mm') : '--:--';
    const endStr = eDate ? format(eDate, 'HH:mm') : '--:--';
    return `${startStr} - ${endStr}`;
  };

  const getCategoryTheme = (category: string) => {
    const cat = (category || '').toUpperCase();
    switch (cat) {
      case 'ACADEMIC':
      case 'ACADEMIC_CLASS':
      case 'ACADEMIA':
      case 'STUDY_DEEP':
      case 'ESTUDIO':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#a855f7]',
          badge: 'bg-purple-950/60 text-purple-300 border-purple-800/50',
          label: 'Estudio / Cursada',
        };
      case 'WORK':
      case 'TRABAJO':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#38bdf8]',
          badge: 'bg-sky-950/60 text-sky-300 border-sky-800/50',
          label: 'Trabajo / Deep Work',
        };
      case 'PROJECTS':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#06b6d4]',
          badge: 'bg-cyan-950/60 text-cyan-300 border-cyan-800/50',
          label: 'Proyectos / Deep Work',
        };
      case 'TRADING':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-teal-500/60 border-l-2 border-l-[#14b8a6]',
          badge: 'bg-teal-950/60 text-teal-300 border-teal-800/50',
          label: 'Trading / Inversiones',
        };
      case 'FITNESS':
      case 'GYM':
      case 'DEPORTE':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#10b981]',
          badge: 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50',
          label: 'Entrenamiento / Salud',
        };
      case 'READING':
      case 'LECTURA':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#eab308]',
          badge: 'bg-amber-950/60 text-amber-300 border-amber-800/50',
          label: 'Lectura',
        };
      case 'HOBBIES':
      case 'PASATIEMPO':
      case 'PASATIEMPOS':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#f43f5e]',
          badge: 'bg-rose-950/60 text-rose-300 border-rose-800/50',
          label: 'Pasatiempos / Personal',
        };
      case 'REST':
      case 'DESCANSO':
        return {
          card: 'bg-[#18181D] text-zinc-100 border-[#2A2A33] hover:border-zinc-500 border-l-2 border-l-[#6366f1]',
          badge: 'bg-indigo-950/60 text-indigo-300 border-indigo-800/50',
          label: 'Descanso / Buffer',
        };
      case 'PERSONAL':
      default:
        return {
          card: 'bg-[#141416] text-zinc-300 border-[#23232A] hover:border-zinc-600 border-l-2 border-l-zinc-500',
          badge: 'bg-zinc-800 text-zinc-400 border-zinc-700',
          label: 'Rutina Personal',
        };
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto p-4 sm:p-6 space-y-6 bg-[#09090B] text-white pb-24">
      {/* Top Header & Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              Agenda & Calendario Semanal
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#161b22] text-zinc-300 border border-[#30363d]">
              {format(currentMonday, "'Semana del' dd 'de' MMMM", { locale: es })}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Visualización integrada de clases, bloques de estudio profundo, trading y descanso protegido.
          </p>
        </div>

        {/* Week Switcher & Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-[#161b22] border border-[#30363d] rounded-xl p-1 shadow-sm">
            <button
              onClick={handlePrevWeek}
              className="p-1.5 rounded-lg hover:bg-[#21262d] text-zinc-400 hover:text-white transition-colors cursor-pointer"
              title="Semana anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleCurrentWeek}
              className="px-3 py-1 text-xs font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              Semana Actual
            </button>
            <button
              onClick={handleNextWeek}
              className="p-1.5 rounded-lg hover:bg-[#21262d] text-zinc-400 hover:text-white transition-colors cursor-pointer"
              title="Semana siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={loadCalendarData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#161b22] text-zinc-300 border border-[#30363d] hover:border-zinc-400 hover:text-white transition-all cursor-pointer"
            title="Refrescar datos"
          >
            <RotateCw className={`w-3.5 h-3.5 text-zinc-400 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          <button
            onClick={onOpenSync || (() => setIsSyncOpen(true))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#161b22] text-zinc-300 border border-[#30363d] hover:border-zinc-400 hover:text-white transition-all cursor-pointer"
            title="Sincronizar con Google Calendar"
          >
            <CalendarIcon className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Sincronizar</span>
          </button>

          {onOpenNewActivity && (
            <button
              onClick={onOpenNewActivity}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#21262d] text-white border border-[#30363d] hover:bg-[#30363d] transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-zinc-400" />
              <span>Actividad</span>
            </button>
          )}

          {onOpenWeeklyGenerator && (
            <button
              onClick={onOpenWeeklyGenerator}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white border border-[#E50914] shadow-[0_0_12px_rgba(229,9,20,0.35)] transition-all cursor-pointer"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-white" />
              <span>Planificar Semana Día por Día</span>
            </button>
          )}
        </div>
      </div>

      {/* Banner Ritual Dominical (Domingo >= 20:00 ART si la semana entrante aún no fue confirmada) */}
      {sundayRitual?.shouldShowBanner && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#161b22] via-[#1b1528] to-[#1a1118] border border-amber-500/40 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-300">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Domingo 22:00 hs ART
                </span>
                <span className="text-[11px] font-mono text-zinc-400">
                  Próx. Lunes: {sundayRitual.nextMondayStr}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-white mt-1">
                🌙 Ritual Dominical: Armá tu semana entrante
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Cargá en minutos tus cursadas fijas, estudio turno mañana/tarde para tus finales y el bloque protegido de trading.
              </p>
            </div>
          </div>

          {(onOpenSundayRitual || onOpenWeeklyGenerator) && (
            <button
              type="button"
              onClick={() =>
                onOpenSundayRitual
                  ? onOpenSundayRitual(sundayRitual.nextMondayStr)
                  : onOpenWeeklyGenerator?.()
              }
              className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-[#E50914] hover:bg-[#b80710] text-white shadow-[0_0_16px_rgba(229,9,20,0.4)] transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>Planificar Semana Entrante</span>
            </button>
          )}
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-1 mr-1">
          <Filter className="w-3 h-3" /> Filtro:
        </span>
        {[
          { id: 'ALL', label: 'Todo' },
          { id: 'WORK', label: 'Trabajo & Foco' },
          { id: 'TRADING', label: 'Trading & Inversiones' },
          { id: 'ACADEMIA', label: 'Facultad & Estudio' },
          { id: 'DEPORTE', label: 'Gimnasio & Run' },
          { id: 'READING', label: 'Lectura' },
          { id: 'HOBBIES', label: 'Pasatiempos' },
          { id: 'REST', label: 'Descanso' },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setCategoryFilter(f.id)}
            className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              categoryFilter === f.id
                ? 'bg-white text-zinc-950 shadow-sm font-bold'
                : 'bg-[#161b22] text-zinc-400 border border-[#30363d] hover:text-white hover:border-zinc-500'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Sleep Restriction Banner */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#121215] border border-[#27272A] rounded-xl text-xs text-zinc-300">
        <span className="flex items-center gap-2">
          <Moon className="w-4 h-4 text-zinc-400" />
          <span>
            <strong className="text-white">Restricción Dura de Sueño:</strong> Ventana 00:00 - 06:30
            sagrada (7.5h de sueño protegidas). Prohibido estudio cognitivo profundo después de las 22:30.
          </span>
        </span>
        <span className="text-[10px] font-mono font-semibold text-zinc-400 uppercase tracking-wider hidden sm:inline">
          Protección Activa
        </span>
      </div>

      {/* SKELETON / LOADER STATE */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3 min-h-[500px]">
          {daysOfWeek.map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col bg-[#121215] border border-[#27272A] rounded-2xl overflow-hidden animate-pulse"
            >
              <div className="p-3 bg-[#18181B] border-b border-[#27272A] space-y-1">
                <div className="h-3 w-16 bg-zinc-700 rounded mx-auto" />
                <div className="h-4 w-10 bg-zinc-600 rounded mx-auto" />
              </div>
              <div className="p-2 space-y-2 flex-1">
                <div className="h-16 bg-zinc-800/60 rounded-xl" />
                <div className="h-20 bg-zinc-800/40 rounded-xl" />
                <div className="h-14 bg-zinc-800/30 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* EMPTY STATE: Si no está cargando y no hay slots */}
      {!loading && slots.length === 0 && (
        <div className="p-12 rounded-2xl bg-[#161b22] border border-[#30363d] text-center space-y-4 max-w-xl mx-auto shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center mx-auto text-[#ff7b72]">
            <CalendarIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-white">
              Semana sin Planificación Activa
            </h3>
            <p className="text-xs text-zinc-400">
              No se encontraron bloques planificados para este período semanal. Puedes generar la propuesta automática basada en tus materias y hábitos.
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            {onOpenNewActivity && (
              <button
                onClick={onOpenNewActivity}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#21262d] hover:bg-[#30363d] text-white border border-[#30363d] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 text-zinc-300" />
                <span>+ Crear actividad</span>
              </button>
            )}
            <button
              onClick={onOpenWorkspaceWizard || onOpenWeeklyGenerator}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white shadow-[0_0_14px_rgba(229,9,20,0.35)] transition-all cursor-pointer"
            >
              <CalendarIcon className="w-4 h-4 text-white" />
              <span>📅 Planificar mi semana paso a paso</span>
            </button>
          </div>
        </div>
      )}

      {/* 7-DAY WEEK GRID */}
      {!loading && slots.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3 min-h-[620px]">
          {daysOfWeek.map((day, idx) => {
            const daySlots = filteredSlots.filter((slot) => {
              const d = safeParseDate(slot.start || slot.startTime);
              if (!d) return false;
              return isSameDay(d, day);
            });

            // Ordenar por hora de inicio
            daySlots.sort((a, b) => {
              const da = safeParseDate(a.start || a.startTime)?.getTime() || 0;
              const db = safeParseDate(b.start || b.startTime)?.getTime() || 0;
              return da - db;
            });

            const isTodayColumn = isToday(day);

            return (
              <div
                key={idx}
                className={`flex flex-col bg-[#121215] border rounded-2xl overflow-hidden ${
                  isTodayColumn
                    ? 'border-white/30 shadow-sm ring-1 ring-white/10'
                    : 'border-[#27272A]'
                }`}
              >
                {/* Day Header */}
                <div
                  className={`p-3 border-b text-center transition-colors ${
                    isTodayColumn
                      ? 'bg-[#F4F4F5] text-[#09090B] border-[#E4E4E7]'
                      : 'bg-[#18181B]/60 border-[#27272A]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider block ${
                        isTodayColumn ? 'text-zinc-600' : 'text-zinc-500'
                      }`}
                    >
                      {format(day, 'EEEE', { locale: es })}
                    </span>
                    {isTodayColumn && (
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-zinc-900 text-white font-mono leading-none">
                        Hoy
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-sm font-extrabold font-mono block mt-0.5 ${
                      isTodayColumn ? 'text-zinc-950' : 'text-zinc-200'
                    }`}
                  >
                    {format(day, 'dd/MM')}
                  </span>
                </div>

                {/* Day Slots List */}
                <div className="p-2 space-y-2 flex-1 overflow-y-auto max-h-[680px]">
                  {daySlots.length === 0 ? (
                    <div className="h-24 flex items-center justify-center text-zinc-600 text-xs font-medium">
                      Sin actividades
                    </div>
                  ) : (
                    daySlots.map((slot) => {
                      const theme = getCategoryTheme(slot.category);
                      const isCompleted =
                        slot.status === 'COMPLETED' || slot.status === 'COMPLETADO';
                      const timeStr = formatSlotTime(slot);

                      return (
                        <div
                          key={slot.id}
                          onClick={() => setSelectedSlot(slot)}
                          className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all hover:scale-[1.01] shadow-sm ${
                            theme.card
                          } ${isCompleted ? 'opacity-40 line-through' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-mono text-[10px] text-zinc-400">
                              {timeStr}
                            </span>
                            {slot.isAutoSlot && (
                              <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-zinc-800 text-zinc-400">
                                Auto
                              </span>
                            )}
                          </div>

                          <div className="font-bold text-white leading-tight">
                            {slot.title}
                          </div>

                          {slot.subject && (
                            <div className="text-[10px] text-zinc-400 mt-1 truncate font-medium">
                              📚 {slot.subject}
                            </div>
                          )}

                          <div className="mt-2 flex items-center justify-between">
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${theme.badge}`}
                            >
                              {theme.label}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleComplete(slot);
                              }}
                              className={`p-1 rounded-md transition-colors ${
                                isCompleted
                                  ? 'text-emerald-400 hover:text-emerald-300'
                                  : 'text-zinc-600 hover:text-zinc-300'
                              }`}
                              title={isCompleted ? 'Marcar pendiente' : 'Completar slot'}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DETAIL MODAL FOR SELECTED SLOT */}
      {selectedSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setSelectedSlot(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#161b22] border border-[#30363d] shadow-2xl p-6 space-y-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                  Detalle de Actividad
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {selectedSlot.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#30363d] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-zinc-400">Horario:</span>
                <span className="text-white font-bold">{formatSlotTime(selectedSlot)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Categoría:</span>
                <span className="text-zinc-300">{selectedSlot.category}</span>
              </div>
              {selectedSlot.subject && (
                <div className="flex justify-between">
                  <span className="text-zinc-400">Materia:</span>
                  <span className="text-[#ff7b72] font-semibold">{selectedSlot.subject}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-zinc-400">Estado:</span>
                <span
                  className={
                    selectedSlot.status === 'COMPLETED' || selectedSlot.status === 'COMPLETADO'
                      ? 'text-emerald-400 font-bold'
                      : 'text-amber-400'
                  }
                >
                  {selectedSlot.status}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              {onOpenReplan && selectedSlot.id && (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedSlot.id;
                    setSelectedSlot(null);
                    onOpenReplan(id);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#21262d] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  Reprogramar
                </button>
              )}

              <button
                type="button"
                onClick={() => handleToggleComplete(selectedSlot)}
                className={`ml-auto px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedSlot.status === 'COMPLETED' || selectedSlot.status === 'COMPLETADO'
                    ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    : 'bg-[#10b981] hover:bg-[#059669] text-black font-extrabold shadow-sm'
                }`}
              >
                {selectedSlot.status === 'COMPLETED' || selectedSlot.status === 'COMPLETADO'
                  ? 'Marcar como Pendiente'
                  : '✓ Marcar como Completado'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de sincronización en vivo iCalendar / Google Calendar */}
      <SyncCalendarModal
        isOpen={isSyncOpen}
        onClose={() => setIsSyncOpen(false)}
      />
    </div>
  );
};

export default CalendarioPage;
