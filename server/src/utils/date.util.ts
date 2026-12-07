/**
 * Helper centralizado de fecha y hora para America/Argentina/Mendoza (UTC-3).
 * Garantiza que entre las 21:00 y 23:59 hora local siga correspondiendo al día actual en Argentina.
 */

import {
  ARG_TIMEZONE,
  ARG_UTC_OFFSET_HOURS,
  ARG_UTC_OFFSET_MS,
  ArgentinaDateParts,
  getArgentinaParts,
  getArgentinaDateStr,
  addDaysToDateStr,
  dateStrToDbDate,
  getArgentinaDbDate,
  extractCalendarDateStr,
  getArgentinaStartOfDayFromStr,
  getArgentinaStartOfDay,
  getArgentinaEndOfDay,
  buildArgentinaDateTime,
  getArgentinaWeekMondayStr,
  getArgentinaDiffDays,
  normalizeCalendarDateForStorage,
} from './argentinaDate';

const argentinaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Mendoza',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Devuelve "YYYY-MM-DD" en zona horaria America/Argentina/Mendoza (UTC-3).
 */
export function getArgentinaDateString(date: Date = new Date()): string {
  const safeDate = isNaN(date.getTime()) ? new Date() : date;
  return argentinaFormatter.format(safeDate);
}

/**
 * Retorna el día de la semana (0 = Dom .. 6 = Sáb) para una cadena "YYYY-MM-DD".
 */
export function getDayOfWeekFromDateStr(dateStr: string): number {
  return dateStrToDbDate(dateStr).getUTCDay();
}

export {
  ARG_TIMEZONE,
  ARG_UTC_OFFSET_HOURS,
  ARG_UTC_OFFSET_MS,
  ArgentinaDateParts,
  getArgentinaParts,
  getArgentinaDateStr,
  addDaysToDateStr,
  dateStrToDbDate,
  getArgentinaDbDate,
  extractCalendarDateStr,
  getArgentinaStartOfDayFromStr,
  getArgentinaStartOfDay,
  getArgentinaEndOfDay,
  buildArgentinaDateTime,
  getArgentinaWeekMondayStr,
  getArgentinaDiffDays,
  normalizeCalendarDateForStorage,
};
