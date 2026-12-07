import React, { useState, useMemo } from 'react';
import {
  format,
  parseISO,
  startOfWeek,
  endOfWeek,
  addDays,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { Snowflake, Flame, Info, CheckCircle2, Calendar as CalendarIcon, ShieldCheck } from 'lucide-react';
import { getArgentinaTodayStr } from '../../utils/argentinaDate';

export interface HeatmapDay {
  date: string; // YYYY-MM-DD
  completedCount: number;
  totalTargetCount: number;
  intensity: number; // 0, 1, 2, 3, 4
  isFrozen: boolean;
  freezeNote?: string | null;
}

interface HabitHeatmapProps {
  data: HeatmapDay[];
  loading?: boolean;
  onSelectDay?: (date: string) => void;
  onOpenFreezeModal?: () => void;
}

export const HabitHeatmap: React.FC<HabitHeatmapProps> = ({
  data,
  loading = false,
  onSelectDay,
  onOpenFreezeModal,
}) => {
  const [hoveredDay, setHoveredDay] = useState<HeatmapDay | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // Mapear los datos recibidos por fecha (YYYY-MM-DD)
  const dataMap = useMemo(() => {
    const map = new Map<string, HeatmapDay>();
    for (const d of data) {
      map.set(d.date, d);
    }
    return map;
  }, [data]);

  // Construir columnas de semanas alineadas de Lunes a Domingo
  const { weeks, monthHeaders } = useMemo(() => {
    if (!data || data.length === 0) return { weeks: [], monthHeaders: [] };

    // Ordenar fechas cronológicamente
    const sorted = [...data].sort((a, b) => a.date.localeCompare(b.date));
    const firstDate = parseISO(sorted[0].date);
    const lastDate = parseISO(sorted[sorted.length - 1].date);

    // Alinear al lunes de la primera semana y al domingo de la última semana
    const gridStart = startOfWeek(firstDate, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(lastDate, { weekStartsOn: 1 });

    const totalDays = Math.ceil((gridEnd.getTime() - gridStart.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    const computedWeeks: (HeatmapDay | null)[][] = [];

    let currentWeek: (HeatmapDay | null)[] = [];
    const months: { label: string; weekIndex: number }[] = [];
    let lastSeenMonth = -1;

    for (let i = 0; i < totalDays; i++) {
      const cur = addDays(gridStart, i);
      const curStr = format(cur, 'yyyy-MM-dd');
      const dayOfWeek = cur.getDay(); // 0 = Domingo, 1 = Lunes, ...
      const rowIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // 0 = Lunes, ..., 6 = Domingo

      // Si empieza una nueva semana (Lunes) y cambia de mes, registrar cabecera
      if (rowIndex === 0) {
        const curMonth = cur.getMonth();
        if (curMonth !== lastSeenMonth) {
          months.push({
            label: format(cur, 'MMM', { locale: es }),
            weekIndex: computedWeeks.length,
          });
          lastSeenMonth = curMonth;
        }
      }

      // Buscar si el día está en el dataset
      const dayInfo = dataMap.get(curStr) || {
        date: curStr,
        completedCount: 0,
        totalTargetCount: 5,
        intensity: 0,
        isFrozen: false,
        freezeNote: null,
      };

      currentWeek.push(dayInfo);

      if (currentWeek.length === 7) {
        computedWeeks.push(currentWeek);
        currentWeek = [];
      }
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      computedWeeks.push(currentWeek);
    }

    return { weeks: computedWeeks, monthHeaders: months };
  }, [data, dataMap]);

  // Cálculos estadísticos rápidos
  const stats = useMemo(() => {
    if (!data || data.length === 0) return { totalDays: 0, consistency: 0, frozenDays: 0, perfectDays: 0 };
    const totalDays = data.length;
    let totalCompleted = 0;
    let totalTarget = 0;
    let frozenDays = 0;
    let perfectDays = 0;

    for (const d of data) {
      if (d.isFrozen) {
        frozenDays++;
      } else {
        totalCompleted += d.completedCount;
        totalTarget += d.totalTargetCount;
        if (d.totalTargetCount > 0 && d.completedCount >= d.totalTargetCount) {
          perfectDays++;
        }
      }
    }

    const consistency = totalTarget > 0 ? Math.round((totalCompleted / totalTarget) * 100) : 0;
    return { totalDays, consistency, frozenDays, perfectDays };
  }, [data]);

  const getColorClass = (day: HeatmapDay | null) => {
    if (!day) return 'bg-transparent border-transparent';
    if (day.isFrozen) {
      return 'bg-sky-400 border-sky-300 text-sky-950 shadow-[0_0_8px_rgba(56,189,248,0.5)]';
    }
    switch (day.intensity) {
      case 1:
        return 'bg-[#0e4429] border-[#006d32]/40';
      case 2:
        return 'bg-[#006d32] border-[#26a641]/50';
      case 3:
        return 'bg-[#26a641] border-[#39d353]/50';
      case 4:
        return 'bg-[#39d353] border-emerald-400 shadow-[0_0_6px_rgba(57,211,83,0.35)]';
      case 0:
      default:
        return 'bg-[#161b22] border-[#27272A]/70 hover:border-zinc-500';
    }
  };

  const handleMouseEnter = (day: HeatmapDay | null, e: React.MouseEvent) => {
    if (!day) return;
    setHoveredDay(day);
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({
      x: rect.left + rect.width / 2,
      y: rect.top - 8,
    });
  };

  const handleMouseLeave = () => {
    setHoveredDay(null);
    setTooltipPos(null);
  };

  const dayLabels = ['Lun', '', 'Mié', '', 'Vie', '', 'Dom'];

  return (
    <section className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 sm:p-6 shadow-sm space-y-5 relative">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Flame className="w-4 h-4" />
            </div>
            <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wider text-white">
              Consistencia & Mapa de Actividad
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#18181B] text-zinc-300 border border-[#27272A]">
              180 Días
            </span>
          </div>
          <p className="text-xs text-zinc-400">
            Visualización de racha continua estilo GitHub. Los días congelados protegen tu disciplina sin reiniciar el contador.
          </p>
        </div>

        {/* Action Button: Freeze Streak */}
        <div className="flex items-center gap-2">
          {onOpenFreezeModal && (
            <button
              onClick={onOpenFreezeModal}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 hover:text-white text-xs font-semibold transition-all shadow-[0_0_12px_rgba(56,189,248,0.15)] cursor-pointer"
              title="Congelar racha por viajes o descanso programado"
            >
              <Snowflake className="w-3.5 h-3.5 animate-pulse text-sky-400" />
              <span>❄️ Congelar Día (Freeze Streak)</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid Container */}
      <div className="overflow-x-auto pb-2 pt-1">
        <div className="min-w-[760px]">
          {/* Months Header Row */}
          <div className="flex ml-8 mb-1.5 text-[10px] font-mono text-zinc-400 relative h-4">
            {monthHeaders.map((m, idx) => (
              <span
                key={idx}
                className="capitalize absolute"
                style={{ left: `${m.weekIndex * 15}px` }}
              >
                {m.label}
              </span>
            ))}
          </div>

          {/* Heatmap Grid (7 rows, N columns) */}
          <div className="flex gap-1.5 items-start">
            {/* Day of Week Labels (L, M, M, J, V, S, D) */}
            <div className="flex flex-col gap-1 text-[9px] font-mono text-zinc-400 pr-1 select-none pt-0.5">
              {dayLabels.map((lbl, idx) => (
                <div key={idx} className="h-3 sm:h-3.5 leading-none flex items-center justify-end w-6">
                  {lbl}
                </div>
              ))}
            </div>

            {/* Weeks Columns */}
            <div className="flex gap-1">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1">
                  {week.map((day, dIdx) => {
                    const isFrozen = day?.isFrozen;
                    const isCurrentDay = day ? day.date === getArgentinaTodayStr() : false;

                    return (
                      <button
                        key={dIdx}
                        type="button"
                        onClick={() => day && onSelectDay && onSelectDay(day.date)}
                        onMouseEnter={(e) => handleMouseEnter(day, e)}
                        onMouseLeave={handleMouseLeave}
                        className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-[3px] border transition-all cursor-pointer relative flex items-center justify-center ${getColorClass(
                          day
                        )} ${
                          isCurrentDay
                            ? 'ring-2 ring-white/50 ring-offset-1 ring-offset-[#121215]'
                            : ''
                        }`}
                        aria-label={day?.date}
                      >
                        {isFrozen && (
                          <span className="text-[7px] leading-none text-sky-950 font-bold select-none">
                            ❄
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Floating Hover Tooltip */}
      {hoveredDay && tooltipPos && (
        <div
          className="fixed z-50 pointer-events-none transform -translate-x-1/2 -translate-y-full transition-all duration-75"
          style={{ left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }}
        >
          <div className="bg-[#18181B] border border-[#27272A] rounded-xl p-2.5 shadow-2xl text-xs text-white max-w-xs space-y-1.5 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 border-b border-[#27272A] pb-1">
              <span className="font-bold capitalize text-zinc-200">
                {format(parseISO(hoveredDay.date), "EEEE d 'de' MMMM", { locale: es })}
              </span>
              {hoveredDay.isFrozen && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  <Snowflake className="w-3 h-3" />
                  Congelado
                </span>
              )}
            </div>

            {hoveredDay.isFrozen ? (
              <div className="space-y-0.5 text-[11px]">
                <p className="text-sky-300 font-semibold">
                  ❄️ {hoveredDay.freezeNote || 'Racha protegida por descanso programado'}
                </p>
                <p className="text-zinc-400 text-[10px]">
                  Racha intacta sin penalización de inactividad.
                </p>
              </div>
            ) : (
              <div className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-3 text-zinc-300">
                  <span>Hábitos cumplidos:</span>
                  <span className="font-mono font-bold text-white">
                    {hoveredDay.completedCount} / {hoveredDay.totalTargetCount}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-zinc-400">
                  <span>Consistencia:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {hoveredDay.totalTargetCount > 0
                      ? Math.round((hoveredDay.completedCount / hoveredDay.totalTargetCount) * 100)
                      : 0}
                    %
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer: Stats & Intensity Legend */}
      <div className="pt-3 border-t border-[#27272A]/70 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-zinc-400">
        {/* Quick summary badges */}
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Consistencia Promedio: <strong className="text-white">{stats.consistency}%</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Días Perfectos (100%): <strong className="text-white">{stats.perfectDays}</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            <span>Días Congelados (Freeze): <strong className="text-white">{stats.frozenDays}</strong></span>
          </div>
        </div>

        {/* Color Legend */}
        <div className="flex items-center gap-2 text-[11px] self-end md:self-auto select-none">
          <span className="text-zinc-500">Menos</span>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-[2px] bg-[#161b22] border border-[#27272A]" title="Nivel 0: 0%" />
            <div className="w-3 h-3 rounded-[2px] bg-[#0e4429] border border-[#006d32]/40" title="Nivel 1: 1-25%" />
            <div className="w-3 h-3 rounded-[2px] bg-[#006d32] border border-[#26a641]/50" title="Nivel 2: 26-50%" />
            <div className="w-3 h-3 rounded-[2px] bg-[#26a641] border border-[#39d353]/50" title="Nivel 3: 51-75%" />
            <div className="w-3 h-3 rounded-[2px] bg-[#39d353] border border-emerald-400" title="Nivel 4: 76-100%" />
            <div className="w-3 h-3 rounded-[2px] bg-sky-400 border border-sky-300 flex items-center justify-center text-[7px] text-sky-950 font-bold" title="Congelado (Streak Freeze)">
              ❄
            </div>
          </div>
          <span className="text-zinc-500">Más</span>
        </div>
      </div>
    </section>
  );
};
