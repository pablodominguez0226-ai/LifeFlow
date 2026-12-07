/**
 * Utilidades de fecha y hora normalizadas para America/Argentina/Mendoza (UTC-3 fijo).
 * Previene desfases entre las 21:00 y las 23:59 hora local causados por toISOString() en UTC.
 */

export const ARG_TIMEZONE = 'America/Argentina/Mendoza';
export const ARG_UTC_OFFSET_HOURS = -3;
export const ARG_UTC_OFFSET_MS = ARG_UTC_OFFSET_HOURS * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ArgentinaDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  dayOfWeek: number; // 0 = Dom .. 6 = Sáb
  hour: number; // 0-23
  minute: number; // 0-59
  dateStr: string; // YYYY-MM-DD
}

/**
 * Extrae las componentes de calendario y reloj en Argentina (UTC-3) para un instante dado.
 */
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

/**
 * Retorna YYYY-MM-DD en Argentina (UTC-3).
 */
export function getArgentinaDateStr(date: Date = new Date()): string {
  return getArgentinaParts(date).dateStr;
}

/**
 * Suma o resta días calendario sobre una cadena YYYY-MM-DD.
 */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 0, 0, 0, 0));
  return dt.toISOString().slice(0, 10);
}

/**
 * Convierte una cadena YYYY-MM-DD a un Date a medianoche UTC (formato compatible con PostgreSQL @db.Date).
 */
export function dateStrToDbDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

/**
 * Retorna la fecha actual en Argentina normalizada para columnas @db.Date de Prisma.
 */
export function getArgentinaDbDate(date: Date = new Date()): Date {
  return dateStrToDbDate(getArgentinaDateStr(date));
}

/**
 * Extrae YYYY-MM-DD de una entrada de fecha (string YYYY-MM-DD, Date @db.Date en 00:00Z, o timestamp ISO).
 * Si viene exactamente a medianoche UTC (00:00:00.000Z), conserva la fecha calendario UTC (p. ej. @db.Date).
 * En cualquier otro caso usa la fecha en America/Argentina/Mendoza (UTC-3).
 */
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
      return getArgentinaDateStr(parsed);
    }
    return getArgentinaDateStr(new Date());
  }

  if (isNaN(input.getTime())) {
    return getArgentinaDateStr(new Date());
  }
  if (
    input.getUTCHours() === 0 &&
    input.getUTCMinutes() === 0 &&
    input.getUTCSeconds() === 0 &&
    input.getUTCMilliseconds() === 0
  ) {
    return input.toISOString().slice(0, 10);
  }
  return getArgentinaDateStr(input);
}

/**
 * Normaliza un YYYY-MM-DD a medianoche en America/Argentina/Mendoza (03:00:00.000Z).
 */
export function getArgentinaStartOfDayFromStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 3, 0, 0, 0));
}

/**
 * Retorna el instante UTC correspondiente a las 00:00:00.000 en Argentina para una fecha dada.
 */
export function getArgentinaStartOfDay(date: Date = new Date()): Date {
  return getArgentinaStartOfDayFromStr(getArgentinaDateStr(date));
}

/**
 * Retorna el instante UTC correspondiente a las 23:59:59.999 en Argentina para una fecha dada.
 */
export function getArgentinaEndOfDay(date: Date = new Date()): Date {
  return new Date(getArgentinaStartOfDay(date).getTime() + MS_PER_DAY - 1);
}

/**
 * Calcula un instante UTC a partir de YYYY-MM-DD y HH:mm en hora de Argentina (UTC-3).
 */
export function buildArgentinaDateTime(dateStr: string, timeStr: string = '00:00'): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, (hh || 0) - ARG_UTC_OFFSET_HOURS, mm || 0, 0, 0));
}

/**
 * Calcula el lunes (YYYY-MM-DD) de la semana de una fecha en Argentina.
 * Si forNextWeek = true y es domingo, devuelve el lunes siguiente (mañana).
 */
export function getArgentinaWeekMondayStr(date: Date = new Date(), nextIfSunday: boolean = false): string {
  const parts = getArgentinaParts(date);
  const diff = parts.dayOfWeek === 0 ? (nextIfSunday ? 1 : -6) : 1 - parts.dayOfWeek;
  return addDaysToDateStr(parts.dateStr, diff);
}

/**
 * Calcula exactamente la diferencia en días calendario en America/Argentina/Mendoza (UTC-3)
 * usando medianoche normalizada: Math.ceil((targetStartOfDay - todayStartOfDay) / 86400000).
 */
export function getArgentinaDiffDays(targetDate: Date | string, referenceDate: Date = new Date()): number {
  const targetStr = extractCalendarDateStr(targetDate);
  const todayStr = getArgentinaDateStr(referenceDate);
  const targetStart = getArgentinaStartOfDayFromStr(targetStr);
  const todayStart = getArgentinaStartOfDayFromStr(todayStr);
  return Math.ceil((targetStart.getTime() - todayStart.getTime()) / MS_PER_DAY);
}

/**
 * Normaliza la fecha recibida para guardar exámenes o vencimientos al mediodía UTC (T12:00:00Z),
 * evitando desplazamientos de día al renderizar en distintas zonas horarias.
 */
export function normalizeCalendarDateForStorage(input: Date | string): Date {
  const dateStr = extractCalendarDateStr(input);
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
}
