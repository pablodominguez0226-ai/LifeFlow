import { Response } from 'express';
import { prisma } from '../db';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import {
  getArgentinaDateString,
  getArgentinaParts,
  getArgentinaWeekMondayStr,
  addDaysToDateStr,
  dateStrToDbDate,
  extractCalendarDateStr,
} from '../utils/date.util';
import { serializeBookWithArgentinaDailyProgress } from './books.controller';
import { serializeHabitDefinition } from './habits.controller';

export async function getHabitsOverview(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const now = new Date();
    const todayStr = getArgentinaDateString(now);
    const argParts = getArgentinaParts(now);

    const [definitions, allLogs, routines] = await Promise.all([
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

    if (definitions.length === 0) {
      return res.status(200).json({
        activeHabitsCount: 0,
        todayCompletedCount: 0,
        todayTotalCount: 0,
        maxStreakDays: 0,
        weeklyConsistency: 0,
        todayDate: todayStr,
        todayDayOfWeek: argParts.dayOfWeek,
        checkInToday: [],
        matrix: [],
        habits: [],
      });
    }

    const mondayStr = getArgentinaWeekMondayStr(now, false);
    const todayDayOfWeek = argParts.dayOfWeek;
    const routineTitleSet = new Set(routines.map((r) => r.title.trim().toLowerCase()));

    const logsByKey = new Map<string, typeof allLogs>();
    for (const log of allLogs) {
      const list = logsByKey.get(log.habitKey) || [];
      list.push(log);
      logsByKey.set(log.habitKey, list);
    }

    const serializedHabits = definitions.map((h) =>
      serializeHabitDefinition(h, logsByKey.get(h.key) || [], routineTitleSet, todayStr)
    );
    const serializedMap = new Map(serializedHabits.map((sh) => [sh.id, sh]));

    // Formatear grilla semanal y métricas en UTC-3 (Argentina)
    const matrix = definitions.map((h) => {
      const sh = serializedMap.get(h.id)!;
      const habitLogs = logsByKey.get(h.key) || [];
      const logByDate = new Map(habitLogs.map((l) => [extractCalendarDateStr(l.date), l]));

      const weekDays = [1, 2, 3, 4, 5, 6, 0].map((dayNum) => {
        const offset = dayNum === 0 ? 6 : dayNum - 1;
        const curDateStr = addDaysToDateStr(mondayStr, offset);
        const log = logByDate.get(curDateStr);

        return {
          dayOfWeek: dayNum,
          date: curDateStr,
          isTarget: h.targetDays.includes(dayNum),
          completed: log ? log.completed : false,
          isFrozen: log ? Boolean(log.isFrozen) : false,
        };
      });

      return {
        id: h.id,
        key: h.key,
        name: h.name,
        category: h.category,
        frequency: sh.frequency,
        preferredTime: sh.preferredTime,
        durationMinutes: sh.durationMinutes,
        streakDays: sh.currentStreak,
        currentStreak: sh.currentStreak,
        completedToday: sh.completedToday,
        hasFixedRoutine: sh.hasFixedRoutine,
        targetDays: h.targetDays,
        last7Days: sh.last7Days,
        weekDays,
      };
    });

    const habitsToday = matrix.filter((h) => h.targetDays.includes(todayDayOfWeek));
    const completedToday = habitsToday.filter(
      (h) => h.weekDays.find((d) => d.dayOfWeek === todayDayOfWeek)?.completed
    ).length;

    const maxStreak = serializedHabits.length > 0
      ? Math.max(...serializedHabits.map((d) => d.currentStreak), 0)
      : 0;

    return res.status(200).json({
      activeHabitsCount: definitions.length,
      todayCompletedCount: completedToday,
      todayTotalCount: habitsToday.length,
      maxStreakDays: maxStreak,
      weeklyConsistency: habitsToday.length > 0 ? Math.round((completedToday / habitsToday.length) * 100) : 0,
      todayDate: todayStr,
      todayDayOfWeek,
      checkInToday: habitsToday.map((h) => ({
        id: h.id,
        key: h.key,
        name: h.name,
        category: h.category,
        frequency: h.frequency,
        targetDays: h.targetDays,
        preferredTime: h.preferredTime,
        durationMinutes: h.durationMinutes,
        streakDays: h.currentStreak,
        currentStreak: h.currentStreak,
        hasFixedRoutine: h.hasFixedRoutine,
        completed: h.weekDays.find((d) => d.dayOfWeek === todayDayOfWeek)?.completed || false,
      })),
      matrix,
      habits: serializedHabits,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function getBooksOverview(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const [reading, queued, finished] = await Promise.all([
      prisma.book.findFirst({
        where: { userId, status: 'READING' },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.book.findMany({
        where: { userId, status: 'QUEUED' },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.book.findMany({
        where: { userId, status: 'FINISHED' },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    const now = new Date();
    return res.status(200).json({
      currentBook: serializeBookWithArgentinaDailyProgress(reading, now),
      queuedBooks: queued.map((b) => serializeBookWithArgentinaDailyProgress(b, now)),
      finishedBooks: finished.map((b) => serializeBookWithArgentinaDailyProgress(b, now)),
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function startReadingBook(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.userId || req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const { bookId } = req.body;
    if (!bookId) return res.status(400).json({ error: 'bookId requerido' });

    const existing = await prisma.book.findFirst({
      where: { id: bookId, userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Libro no encontrado en tu biblioteca' });
    }

    await prisma.book.updateMany({
      where: { userId, status: 'READING' },
      data: { status: 'QUEUED' },
    });

    const activated = await prisma.book.update({
      where: { id: bookId },
      data: { status: 'READING' },
    });

    return res.status(200).json({
      success: true,
      book: serializeBookWithArgentinaDailyProgress(activated),
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}
