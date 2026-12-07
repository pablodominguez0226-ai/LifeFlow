/**
 * Utilidades de fecha y hora normalizadas para America/Argentina/Mendoza (UTC-3 fijo).
 * Garantiza cálculos exactos entre las 21:00 y las 23:59 hora Argentina sin saltos por UTC.
 */

export const ARG_UTC_OFFSET_HOURS = -3;
export const ARG_UTC_OFFSET_MS = ARG_UTC_OFFSET_HOURS * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ArgentinaDateParts {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  hour: number;
  minute: number;
  dateStr: string;
}

export function getArgentinaParts(date: Date = new Date()): ArgentinaDateParts {
  const shifted = new Date(date.getTime() + ARG_UTC_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const dayOfWeek = shifted.getUTCDay();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dayOfWeek, hour, minute, dateStr };
}

export function getArgentinaTodayStr(date: Date = new Date()): string {
  return getArgentinaParts(date).dateStr;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 0, 0, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function extractCalendarDateStr(input: Date | string): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      if (
        parsed.getUTCHours() === 0 &&
        parsed.getUTCMinutes() === 0 &&
        parsed.getUTCSeconds() === 0 &&
        parsed.getUTCMilliseconds() === 0
      ) {
        return parsed.toISOString().slice(0, 10);
      }
      return getArgentinaParts(parsed).dateStr;
    }
    return getArgentinaTodayStr();
  }

  if (isNaN(input.getTime())) {
    return getArgentinaTodayStr();
  }
  if (
    input.getUTCHours() === 0 &&
    input.getUTCMinutes() === 0 &&
    input.getUTCSeconds() === 0 &&
    input.getUTCMilliseconds() === 0
  ) {
    return input.toISOString().slice(0, 10);
  }
  return getArgentinaParts(input).dateStr;
}

export function getArgentinaStartOfDayFromStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 3, 0, 0, 0));
}

export function getArgentinaExamDiffDays(examDate: Date | string, referenceDate: Date = new Date()): number {
  const examStr = extractCalendarDateStr(examDate);
  const todayStr = getArgentinaTodayStr(referenceDate);
  const examStartOfDay = getArgentinaStartOfDayFromStr(examStr);
  const todayStartOfDay = getArgentinaStartOfDayFromStr(todayStr);
  return Math.ceil((examStartOfDay.getTime() - todayStartOfDay.getTime()) / MS_PER_DAY);
}

export function formatExamCountdownLabel(diffDays: number): string {
  if (diffDays < 0) return 'Finalizado';
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Mañana';
  return `En ${diffDays} días`;
}

export function formatCalendarDateEs(dateInput: Date | string): string {
  const dateStr = extractCalendarDateStr(dateInput);
  const [y, m, d] = dateStr.split('-').map(Number);
  const safeNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return safeNoon.toLocaleDateString('es-AR', {
    timeZone: 'America/Argentina/Mendoza',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function getArgentinaWeekMondayStr(date: Date = new Date(), nextIfSundayEvening: boolean = false): string {
  const parts = getArgentinaParts(date);
  if (parts.dayOfWeek === 0) {
    return addDaysToDateStr(parts.dateStr, nextIfSundayEvening && parts.hour >= 20 ? 1 : -6);
  }
  return addDaysToDateStr(parts.dateStr, 1 - parts.dayOfWeek);
}
