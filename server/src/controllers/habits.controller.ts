import { Response } from 'express';
import { Category, SlotStatus } from '@prisma/client';
import { prisma } from '../db';
import { calculateExamPriorities } from '../services/scheduler.service';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import {
  getArgentinaDateString,
  getArgentinaParts,
  getArgentinaDbDate,
  addDaysToDateStr,
  dateStrToDbDate,
  extractCalendarDateStr,
  getArgentinaStartOfDay,
  getArgentinaEndOfDay,
  getDayOfWeekFromDateStr,
} from '../utils/date.util';

// Definición estricta de hábitos del sistema (referencia de catálogo si el usuario los adopta)
export const SYSTEM_HABITS = [
  { key: 'wake_up', label: 'Despertar y Rutina Matutina', category: 'PERSONAL', days: [1, 2, 3, 4, 5] },
  { key: 'focus_work', label: 'Bloque de Foco y Trabajo', category: 'PERSONAL', days: [1, 2, 3, 4, 5] },
  { key: 'fitness', label: 'Actividad Física / Salud', category: 'FITNESS', days: [1, 2, 4, 5] },
  { key: 'reading', label: 'Lectura de Libros (20 min)', category: 'READING', days: [0, 1, 2, 3, 4, 5, 6] },
];

export type HabitFrequency = 'DAILY' | 'WEEKDAYS' | 'CUSTOM';

export function normalizeHabitCategory(raw?: unknown): Category {
  if (!raw) return Category.PERSONAL;
  const val = String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (['HABITS', 'GENERAL', 'PERSONAL', 'HABITO GENERAL', 'BIENESTAR'].includes(val)) {
    return Category.PERSONAL;
  }
  if (['FITNESS', 'GYM', 'SALUD', 'DEPORTE', 'SALUD / FITNESS', 'ENTRENAMIENTO'].includes(val)) {
    return Category.FITNESS;
  }
  if (['READING', 'LECTURA', 'LIBRO', 'LIBROS'].includes(val)) {
    return Category.READING;
  }
  if (['ACADEMIC', 'ESTUDIO', 'ACADEMIA', 'CURSADA', 'FACULTAD'].includes(val)) {
    return Category.ACADEMIC;
  }
  if (['TRADING', 'INVERSION', 'INVERSIONES', 'FINANZAS', 'FINANCE', 'MERCADO'].includes(val)) {
    return Category.TRADING;
  }
  if (['WORK', 'TRABAJO', 'TRABAJO / TRADING', 'EMPLEO', 'OFICINA'].includes(val)) {
    return Category.WORK;
  }
  if (['PROJECTS', 'PROYECTOS'].includes(val)) {
    return Category.PROJECTS;
  }
  if (['HOBBIES', 'PASATIEMPOS', 'PASATIEMPO'].includes(val)) {
    return Category.HOBBIES;
  }
  if (['REST', 'DESCANSO', 'SUENO', 'MEDITACION'].includes(val)) {
    return Category.REST;
  }

  if (val.includes('FIT') || val.includes('SALUD') || val.includes('GYM') || val.includes('ENTREN')) {
    return Category.FITNESS;
  }
  if (val.includes('LECT') || val.includes('LIBR') || val.includes('READ')) return Category.READING;
  if (val.includes('ESTUD') || val.includes('ACADEM')) return Category.ACADEMIC;
  if (val.includes('TRADING')) return Category.TRADING;
  if (val.includes('TRABAJ') || val.includes('WORK')) return Category.WORK;
  if (val.includes('PROYECT')) return Category.PROJECTS;
  if (val.includes('HOBB') || val.includes('PASATIEMP')) return Category.HOBBIES;
  if (val.includes('DESCAN') || val.includes('REST') || val.includes('MEDIT')) return Category.REST;

  return Category.PERSONAL;
}

export function parseTargetDaysAndFrequency(
  rawFrequency?: unknown,
  rawTargetDays?: unknown
): { frequency: HabitFrequency; targetDays: number[] } {
  let parsedDays: number[] | null = null;

  if (Array.isArray(rawTargetDays)) {
    parsedDays = rawTargetDays
      .map((d) => Number(d))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  } else if (typeof rawTargetDays === 'string' && rawTargetDays.trim()) {
    const trimmed = rawTargetDays.trim();
    try {
      const jsonParsed = JSON.parse(trimmed);
      if (Array.isArray(jsonParsed)) {
        parsedDays = jsonParsed
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      }
    } catch {
      parsedDays = trimmed
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    }
  }

  if (parsedDays) {
    parsedDays = Array.from(new Set(parsedDays)).sort((a, b) => a - b);
  }

  const freqUpper = typeof rawFrequency === 'string' ? rawFrequency.trim().toUpperCase() : '';

  if (freqUpper === 'DAILY') {
    return { frequency: 'DAILY', targetDays: [0, 1, 2, 3, 4, 5, 6] };
  }
  if (freqUpper === 'WEEKDAYS') {
    return { frequency: 'WEEKDAYS', targetDays: [1, 2, 3, 4, 5] };
  }
  if (freqUpper === 'CUSTOM') {
    const days = parsedDays && parsedDays.length > 0 ? parsedDays : [1, 2, 3, 4, 5];
    return { frequency: 'CUSTOM', targetDays: days };
  }

  // Infer frequency when not explicitly passed
  if (parsedDays && parsedDays.length > 0) {
    if (parsedDays.length === 7) {
      return { frequency: 'DAILY', targetDays: parsedDays };
    }
    if (
      parsedDays.length === 5 &&
      [1, 2, 3, 4, 5].every((d, idx) => parsedDays![idx] === d)
    ) {
      return { frequency: 'WEEKDAYS', targetDays: parsedDays };
    }
    return { frequency: 'CUSTOM', targetDays: parsedDays };
  }

  return { frequency: 'DAILY', targetDays: [0, 1, 2, 3, 4, 5, 6] };
}

export function inferHabitFrequency(frequency: string | null | undefined, targetDays: number[]): HabitFrequency {
  const upper = (frequency || '').toUpperCase();
  if (upper === 'DAILY' || upper === 'WEEKDAYS' || upper === 'CUSTOM') {
    return upper as HabitFrequency;
  }
  const sorted = Array.from(new Set(targetDays || [])).sort((a, b) => a - b);
  if (sorted.length === 7) return 'DAILY';
  if (sorted.length === 5 && [1, 2, 3, 4, 5].every((d, i) => sorted[i] === d)) return 'WEEKDAYS';
  return 'CUSTOM';
}

export function normalizePreferredTime(raw?: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return trimmed;
  const upper = trimmed.toUpperCase();
  if (['MORNING', 'AFTERNOON', 'EVENING'].includes(upper)) return upper;
  return trimmed.slice(0, 16);
}

/**
 * Calcula la racha actual real de un hábito usando fechas de calendario en America/Argentina/Mendoza (UTC-3).
 */
export function computeHabitStreakFromLogs(
  targetDays: number[],
  logMapByDate: Map<string, { completed: boolean; isFrozen: boolean }>,
  todayStr: string = getArgentinaDateString(new Date())
): number {
  const effectiveTargetDays =
    Array.isArray(targetDays) && targetDays.length > 0 ? targetDays : [0, 1, 2, 3, 4, 5, 6];

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const dStr = addDaysToDateStr(todayStr, -i);
    const dayOfWeek = getDayOfWeekFromDateStr(dStr);
    const log = logMapByDate.get(dStr);

    if (log?.completed) {
      streak++;
      continue;
    }

    if (log?.isFrozen) {
      continue;
    }

    if (!effectiveTargetDays.includes(dayOfWeek)) {
      continue;
    }

    // Si es hoy y aún no está completado, no romper la racha acumulada hasta ayer
    if (i === 0) {
      continue;
    }

    break;
  }

  return streak;
}

export function buildLast7DaysHistory(
  targetDays: number[],
  logMapByDate: Map<string, { completed: boolean; isFrozen: boolean }>,
  todayStr: string = getArgentinaDateString(new Date())
) {
  const effectiveTargetDays =
    Array.isArray(targetDays) && targetDays.length > 0 ? targetDays : [0, 1, 2, 3, 4, 5, 6];
  const history = [];

  for (let offset = -6; offset <= 0; offset++) {
    const dStr = addDaysToDateStr(todayStr, offset);
    const dayOfWeek = getDayOfWeekFromDateStr(dStr);
    const log = logMapByDate.get(dStr);
    history.push({
      date: dStr,
      dayOfWeek,
      isTarget: effectiveTargetDays.includes(dayOfWeek),
      completed: Boolean(log?.completed),
      isFrozen: Boolean(log?.isFrozen),
    });
  }

  return history;
}

export function serializeHabitDefinition(
  habit: any,
  logsForHabit: Array<{ date: Date | string; completed: boolean; isFrozen: boolean }>,
  routineTitleSet: Set<string>,
  todayStr: string = getArgentinaDateString(new Date())
) {
  const logMapByDate = new Map<string, { completed: boolean; isFrozen: boolean }>();
  for (const l of logsForHabit) {
    const dStr = extractCalendarDateStr(l.date);
    logMapByDate.set(dStr, {
      completed: Boolean(l.completed),
      isFrozen: Boolean(l.isFrozen),
    });
  }

  const todayLog = logMapByDate.get(todayStr);
  const currentStreak = computeHabitStreakFromLogs(habit.targetDays, logMapByDate, todayStr);
  const last7Days = buildLast7DaysHistory(habit.targetDays, logMapByDate, todayStr);
  const frequency = inferHabitFrequency(habit.frequency, habit.targetDays);
  const hasFixedRoutine = routineTitleSet.has(habit.name.trim().toLowerCase());

  return {
    id: habit.id,
    userId: habit.userId,
    key: habit.key,
    name: habit.name,
    category: habit.category,
    frequency,
    targetDays: habit.targetDays,
    preferredTime: habit.preferredTime ?? null,
    durationMinutes: Number(habit.durationMinutes ?? 0),
    streakDays: currentStreak,
    currentStreak,
    completedToday: Boolean(todayLog?.completed),
    frozenToday: Boolean(todayLog?.isFrozen),
    last7Days,
    history7Days: last7Days,
    hasFixedRoutine,
    createdAt: habit.createdAt,
  };
}

/**
 * Recalcula rachas para cada hábito de un usuario usando fechas en America/Argentina/Mendoza (UTC-3).
 * Si un día está marcado como isFrozen, la racha NO se reinicia a cero (se mantiene intacta).
 */
export async function recalculateHabitStreaks(userId: string) {
  try {
    if (!userId) return;
    const definitions = await prisma.habitDefinition.findMany({
      where: { userId },
    });
    if (definitions.length === 0) return;

    const allLogs = await prisma.habitLog.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
    });

    const logsByHabitKey = new Map<string, Map<string, { completed: boolean; isFrozen: boolean }>>();
    for (const log of allLogs) {
      const dStr = extractCalendarDateStr(log.date);
      let map = logsByHabitKey.get(log.habitKey);
      if (!map) {
        map = new Map();
        logsByHabitKey.set(log.habitKey, map);
      }
      map.set(dStr, {
        completed: log.completed,
        isFrozen: Boolean(log.isFrozen),
      });
    }

    const todayStr = getArgentinaDateString(new Date());

    for (const habit of definitions) {
      const habitLogsMap = logsByHabitKey.get(habit.key) || new Map();
      const streak = computeHabitStreakFromLogs(habit.targetDays, habitLogsMap, todayStr);

      if (habit.streakDays !== streak) {
        await prisma.habitDefinition.update({
          where: { id: habit.id },
          data: { streakDays: streak },
        });
      }
    }
  } catch (err) {
    console.warn('Error recalculating habit streaks:', err);
  }
}

async function performHabitToggle(userId: string, habit: { id: string; key: string }, dateStr: string) {
  const targetDate = dateStrToDbDate(dateStr);

  const existing = await prisma.habitLog.findUnique({
    where: {
      userId_habitKey_date: {
        userId,
        habitKey: habit.key,
        date: targetDate,
      },
    },
  });

  const isCompleted = existing ? !existing.completed : true;

  await prisma.habitLog.upsert({
    where: {
      userId_habitKey_date: {
        userId,
        habitKey: habit.key,
        date: targetDate,
      },
    },
    update: { completed: isCompleted, isFrozen: false, freezeNote: null },
    create: { userId, habitKey: habit.key, date: targetDate, completed: true, isFrozen: false },
  });

  await recalculateHabitStreaks(userId);

  const updatedHabit = await prisma.habitDefinition.findUnique({
    where: { id: habit.id },
    select: { streakDays: true },
  });

  let dynamicSlot = null;

  // Reactividad: Si se completa Gym un día programado, liberar el slot y sugerir estudio
  if (habit.key === 'gym' && isCompleted) {
    const now = new Date();
    const startOfDay = getArgentinaStartOfDay(now);
    const endOfDay = getArgentinaEndOfDay(now);

    const gymSlot = await prisma.plannedSlot.findFirst({
      where: {
        userId,
        category: Category.FITNESS,
        start: { gte: startOfDay, lte: endOfDay },
        status: SlotStatus.PENDING,
      },
    });

    if (gymSlot) {
      await prisma.plannedSlot.update({
        where: { id: gymSlot.id },
        data: { status: SlotStatus.FREED },
      });

      const exams = await prisma.exam.findMany({
        where: { userId, date: { gte: startOfDay } },
      });
      const priorities = calculateExamPriorities(exams, now);
      const topSubject = Object.entries(priorities).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Estudio General';

      dynamicSlot = await prisma.plannedSlot.create({
        data: {
          userId,
          weeklyPlanId: gymSlot.weeklyPlanId,
          title: `Estudio Sugerido (Post-Gym): ${topSubject}`,
          category: Category.ACADEMIC,
          subject: topSubject,
          start: gymSlot.start,
          end: gymSlot.end,
          isAutoSlot: true,
          status: SlotStatus.PENDING,
        },
      });
    }
  }

  return {
    success: true,
    habitId: habit.id,
    habitKey: habit.key,
    completed: isCompleted,
    date: dateStr,
    currentStreak: updatedHabit?.streakDays ?? 0,
    dynamicSlot,
  };
}

/**
 * GET /api/habits
 * Lista todos los HabitDefinition del usuario con completedToday, historial 7 días y currentStreak en UTC-3.
 */
export async function listHabits(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const todayStr = getArgentinaDateString(new Date());

    const [definitions, logs, routines] = await Promise.all([
      prisma.habitDefinition.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.habitLog.findMany({
        where: { userId },
        orderBy: { date: 'desc' },
      }),
      prisma.fixedRoutine.findMany({
        where: { userId },
        select: { title: true },
      }),
    ]);

    const routineTitleSet = new Set(routines.map((r) => r.title.trim().toLowerCase()));
    const logsByKey = new Map<string, typeof logs>();
    for (const log of logs) {
      const list = logsByKey.get(log.habitKey) || [];
      list.push(log);
      logsByKey.set(log.habitKey, list);
    }

    const result = definitions.map((habit) =>
      serializeHabitDefinition(habit, logsByKey.get(habit.key) || [], routineTitleSet, todayStr)
    );

    return res.status(200).json(result);
  } catch (error: any) {
    console.error('Error listing habits:', error);
    return res.status(500).json({ error: error.message || 'Error al listar hábitos' });
  }
}

/**
 * POST /api/habits
 * Crea un nuevo hábito validando nombre no vacío ni duplicado para ese userId.
 */
export async function createHabit(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const { name, category, frequency, targetDays, preferredTime, durationMinutes } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'El nombre del hábito es obligatorio' });
    }

    const trimmedName = name.trim();

    const duplicate = await prisma.habitDefinition.findFirst({
      where: {
        userId,
        name: { equals: trimmedName, mode: 'insensitive' },
      },
    });
    if (duplicate) {
      return res.status(409).json({ error: `Ya existe un hábito llamado "${duplicate.name}"` });
    }

    const parsedSchedule = parseTargetDaysAndFrequency(frequency, targetDays);
    const normalizedCategory = normalizeHabitCategory(category);
    const normalizedTime = normalizePreferredTime(preferredTime);
    const safeDuration = Math.max(0, Math.min(480, Math.round(Number(durationMinutes) || 0)));

    const slug =
      trimmedName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '')
        .substring(0, 30) || 'habit';
    const key = `${slug}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const habit = await prisma.habitDefinition.create({
      data: {
        userId,
        key,
        name: trimmedName,
        category: normalizedCategory,
        frequency: parsedSchedule.frequency,
        targetDays: parsedSchedule.targetDays,
        preferredTime: normalizedTime,
        durationMinutes: safeDuration,
        streakDays: 0,
      },
    });

    const todayStr = getArgentinaDateString(new Date());
    const routines = await prisma.fixedRoutine.findMany({
      where: { userId },
      select: { title: true },
    });
    const routineTitleSet = new Set(routines.map((r) => r.title.trim().toLowerCase()));

    return res.status(201).json(serializeHabitDefinition(habit, [], routineTitleSet, todayStr));
  } catch (error: any) {
    console.error('Error creating habit:', error);
    return res.status(500).json({ error: error.message || 'Error al crear el hábito' });
  }
}

/**
 * PATCH /api/habits/:id
 * Verifica pertenencia y actualiza el hábito.
 */
export async function updateHabit(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const id = String(req.params.id);
    const existing = await prisma.habitDefinition.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Hábito no encontrado o no pertenece a tu cuenta' });
    }

    const { name, category, frequency, targetDays, preferredTime, durationMinutes } = req.body || {};
    const updateData: any = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'El nombre del hábito no puede estar vacío' });
      }
      const trimmedName = name.trim();
      const duplicate = await prisma.habitDefinition.findFirst({
        where: {
          userId,
          id: { not: id },
          name: { equals: trimmedName, mode: 'insensitive' },
        },
      });
      if (duplicate) {
        return res.status(409).json({ error: `Ya existe otro hábito llamado "${duplicate.name}"` });
      }
      updateData.name = trimmedName;
    }

    if (category !== undefined) {
      updateData.category = normalizeHabitCategory(category);
    }

    if (frequency !== undefined || targetDays !== undefined) {
      const parsed = parseTargetDaysAndFrequency(
        frequency !== undefined ? frequency : existing.frequency,
        targetDays !== undefined ? targetDays : existing.targetDays
      );
      updateData.frequency = parsed.frequency;
      updateData.targetDays = parsed.targetDays;
    }

    if (preferredTime !== undefined) {
      updateData.preferredTime = normalizePreferredTime(preferredTime);
    }

    if (durationMinutes !== undefined) {
      updateData.durationMinutes = Math.max(0, Math.min(480, Math.round(Number(durationMinutes) || 0)));
    }

    const updated = await prisma.habitDefinition.update({
      where: { id },
      data: updateData,
    });

    await recalculateHabitStreaks(userId);

    const [refreshed, logs, routines] = await Promise.all([
      prisma.habitDefinition.findUnique({ where: { id } }),
      prisma.habitLog.findMany({ where: { userId, habitKey: updated.key } }),
      prisma.fixedRoutine.findMany({ where: { userId }, select: { title: true } }),
    ]);

    const todayStr = getArgentinaDateString(new Date());
    const routineTitleSet = new Set(routines.map((r) => r.title.trim().toLowerCase()));

    return res
      .status(200)
      .json(serializeHabitDefinition(refreshed || updated, logs, routineTitleSet, todayStr));
  } catch (error: any) {
    console.error('Error updating habit:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar el hábito' });
  }
}

/**
 * DELETE /api/habits/:id
 * Verifica pertenencia, elimina HabitLogs y HabitDefinition en transacción.
 * Si ?removeFromPlanner=true, elimina también las FixedRoutine del usuario con ese mismo título.
 */
export async function deleteHabit(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const id = String(req.params.id);
    const existing = await prisma.habitDefinition.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Hábito no encontrado o no pertenece a tu cuenta' });
    }

    const removeFromPlanner =
      req.query.removeFromPlanner === 'true' ||
      req.query.removeFromPlanner === '1' ||
      req.body?.removeFromPlanner === true;

    const txResult = await prisma.$transaction(async (tx) => {
      const deletedLogs = await tx.habitLog.deleteMany({
        where: { userId, habitKey: existing.key },
      });

      await tx.habitDefinition.delete({
        where: { id: existing.id },
      });

      let removedRoutinesCount = 0;
      if (removeFromPlanner) {
        const deletedRoutines = await tx.fixedRoutine.deleteMany({
          where: {
            userId,
            title: { equals: existing.name, mode: 'insensitive' },
          },
        });
        removedRoutinesCount = deletedRoutines.count;
      }

      return {
        deletedLogsCount: deletedLogs.count,
        removedRoutinesCount,
      };
    });

    return res.status(200).json({
      success: true,
      deletedId: existing.id,
      ...txResult,
    });
  } catch (error: any) {
    console.error('Error deleting habit:', error);
    return res.status(500).json({ error: error.message || 'Error al eliminar el hábito' });
  }
}

/**
 * POST /api/habits/:id/toggle
 * Marca o desmarca el log del día actual (UTC-3) sin crear duplicados.
 */
export async function toggleHabitById(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const id = String(req.params.id);
    const habit = await prisma.habitDefinition.findFirst({
      where: { id, userId },
    });
    if (!habit) {
      return res.status(404).json({ error: 'Hábito no encontrado o no pertenece a tu cuenta' });
    }

    const dateStr = req.body?.date ? extractCalendarDateStr(req.body.date) : getArgentinaDateString(new Date());
    const result = await performHabitToggle(userId, habit, dateStr);
    return res.status(200).json(result);
  } catch (error: any) {
    console.error('Error toggling habit by id:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar el hábito' });
  }
}

export async function getHabitsToday(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const now = new Date();
    const argParts = getArgentinaParts(now);
    const todayDbDate = dateStrToDbDate(getArgentinaDateString(now));

    const [definitions, logs] = await Promise.all([
      prisma.habitDefinition.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.habitLog.findMany({
        where: { userId, date: todayDbDate },
      }),
    ]);

    const logsMap = new Map(logs.map((l) => [l.habitKey, l.completed]));

    const habitsForToday = definitions
      .filter((h) => h.targetDays.includes(argParts.dayOfWeek))
      .map((h) => ({
        id: h.id,
        key: h.key,
        label: h.name,
        name: h.name,
        category: h.category,
        completed: logsMap.get(h.key) || false,
      }));

    return res.status(200).json(habitsForToday);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function toggleHabit(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const { habitKey, habitId, date } = req.body || {};
    if (!habitKey && !habitId) {
      return res.status(400).json({ error: 'habitKey o habitId es requerido' });
    }

    const habit = habitId
      ? await prisma.habitDefinition.findFirst({ where: { id: String(habitId), userId } })
      : await prisma.habitDefinition.findFirst({ where: { userId, key: String(habitKey) } });

    if (!habit) {
      return res.status(404).json({ error: 'Hábito no encontrado para tu cuenta' });
    }

    const dateStr = date ? extractCalendarDateStr(date) : getArgentinaDateString(new Date());
    const result = await performHabitToggle(userId, habit, dateStr);
    return res.status(200).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

/**
 * GET /api/habits/heatmap
 * Retorna datos agrupados por día para el Heatmap estilo GitHub usando offset UTC-3 (Argentina).
 */
export async function getHabitsHeatmap(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const daysParam = req.query.days ? parseInt(req.query.days as string, 10) : 180;
    const daysCount = isNaN(daysParam) || daysParam <= 0 ? 180 : Math.min(daysParam, 365);

    const todayStr = getArgentinaDateString(new Date());
    const startStr = addDaysToDateStr(todayStr, -(daysCount - 1));
    const startDate = dateStrToDbDate(startStr);
    const endDate = dateStrToDbDate(todayStr);

    const definitions = await prisma.habitDefinition.findMany({
      where: { userId },
    });

    if (definitions.length === 0) {
      const emptyHeatmap = [];
      for (let i = 0; i < daysCount; i++) {
        const curStr = addDaysToDateStr(startStr, i);
        emptyHeatmap.push({
          date: curStr,
          completedCount: 0,
          totalTargetCount: 0,
          intensity: 0,
          isFrozen: false,
          freezeNote: null,
        });
      }
      return res.status(200).json(emptyHeatmap);
    }

    const logs = await prisma.habitLog.findMany({
      where: {
        userId,
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const logsByDate = new Map<string, typeof logs>();
    for (const log of logs) {
      const dStr = extractCalendarDateStr(log.date);
      const existing = logsByDate.get(dStr) || [];
      existing.push(log);
      logsByDate.set(dStr, existing);
    }

    const heatmap = [];
    for (let i = 0; i < daysCount; i++) {
      const dateStr = addDaysToDateStr(startStr, i);
      const dayOfWeek = getDayOfWeekFromDateStr(dateStr);

      const targetHabits = definitions.filter((d) => d.targetDays.includes(dayOfWeek));
      const totalTargetCount = targetHabits.length > 0 ? targetHabits.length : definitions.length;

      const dayLogs = logsByDate.get(dateStr) || [];
      const isFrozen = dayLogs.some((l) => l.isFrozen);
      const freezeNote = dayLogs.find((l) => l.isFrozen)?.freezeNote || null;
      const completedCount = dayLogs.filter((l) => l.completed).length;

      let intensity = 0;
      if (completedCount > 0 && totalTargetCount > 0) {
        const ratio = completedCount / totalTargetCount;
        if (ratio <= 0.25) intensity = 1;
        else if (ratio <= 0.5) intensity = 2;
        else if (ratio <= 0.75) intensity = 3;
        else intensity = 4;
      }

      heatmap.push({
        date: dateStr,
        completedCount,
        totalTargetCount,
        intensity,
        isFrozen,
        freezeNote,
      });
    }

    return res.status(200).json(heatmap);
  } catch (error: any) {
    console.error('Error in getHabitsHeatmap:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * POST /api/habits/freeze
 * Congela la racha para un día específico (viaje, descanso programado o feriado).
 */
export async function freezeStreakDay(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const { date, reason } = req.body;
    const dateStr = date ? extractCalendarDateStr(date) : getArgentinaDateString(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ error: 'Formato de fecha inválido. Usar YYYY-MM-DD.' });
    }

    const targetDate = dateStrToDbDate(dateStr);
    if (isNaN(targetDate.getTime())) {
      return res.status(400).json({ error: 'Formato de fecha inválido. Usar YYYY-MM-DD.' });
    }

    const definitions = await prisma.habitDefinition.findMany({
      where: { userId },
    });

    const note = reason?.trim() || 'Streak Freeze Programado';
    const results = [];

    for (const habit of definitions) {
      const record = await prisma.habitLog.upsert({
        where: {
          userId_habitKey_date: {
            userId,
            habitKey: habit.key,
            date: targetDate,
          },
        },
        update: {
          isFrozen: true,
          completed: false,
          freezeNote: note,
        },
        create: {
          userId,
          habitKey: habit.key,
          date: targetDate,
          completed: false,
          isFrozen: true,
          freezeNote: note,
        },
      });
      results.push(record);
    }

    await recalculateHabitStreaks(userId);

    return res.status(200).json({
      success: true,
      message: `Día ${dateStr} congelado correctamente. Racha preservada.`,
      date: dateStr,
      reason: note,
      frozenCount: results.length,
    });
  } catch (error: any) {
    console.error('Error in freezeStreakDay:', error);
    return res.status(500).json({ error: error.message });
  }
}

export const HabitsController = {
  listHabits,
  createHabit,
  updateHabit,
  deleteHabit,
  toggleHabitById,
  getHabitsToday,
  toggleHabit,
  getHabitsHeatmap,
  freezeStreakDay,
  recalculateHabitStreaks,
};
