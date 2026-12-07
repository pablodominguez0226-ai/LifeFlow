import { Request, Response } from 'express';
import { prisma } from '../db';
import { Category, SlotStatus } from '@prisma/client';
import { SchedulerService } from '../services/scheduler.service';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import { normalizeCategory } from '../routes/lifeflow.routes';
import {
  getArgentinaParts,
  getArgentinaDateStr,
  getArgentinaDbDate,
  addDaysToDateStr,
  dateStrToDbDate,
  extractCalendarDateStr,
  getArgentinaStartOfDayFromStr,
  getArgentinaStartOfDay,
  getArgentinaEndOfDay,
  buildArgentinaDateTime,
  getArgentinaWeekMondayStr,
  getArgentinaDiffDays,
} from '../utils/argentinaDate';

async function buildSundayRitualStatus(userId: string, now: Date = new Date()) {
  const argNow = getArgentinaParts(now);
  const nextMondayStr = getArgentinaWeekMondayStr(now, true);
  const nextMondayStart = getArgentinaStartOfDayFromStr(nextMondayStr);
  const nextMondayEnd = getArgentinaStartOfDayFromStr(addDaysToDateStr(nextMondayStr, 7));

  const nextWeekSlotsCount = await prisma.plannedSlot.count({
    where: {
      userId,
      start: { gte: nextMondayStart, lt: nextMondayEnd },
    },
  });

  const hasNextWeekConfirmed = nextWeekSlotsCount > 0;
  const isSunday = argNow.dayOfWeek === 0;
  const isSundayEvening = isSunday && argNow.hour >= 20;

  return {
    isSunday,
    isSundayEvening,
    shouldShowBanner: isSundayEvening && !hasNextWeekConfirmed,
    hasNextWeekConfirmed,
    nextMondayStr,
    currentDateArt: argNow.dateStr,
    currentHourArt: argNow.hour,
  };
}

export class PlannerController {
  /**
   * GET /api/planner/pre-check
   * Retorna datos de pre-auditoría para el Asistente Interactivo de Planificación Semanal:
   * a) Exámenes futuros persistentes (sin límite arbitrario) con días restantes en UTC-3.
   * b) Rutinas fijas activas (cursados, gym, running, trading, bots/ia).
   * c) Estado del Ritual Dominical (domingo >= 20:00).
   */
  public static async getPreCheck(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const now = new Date();
      const mondayStr =
        typeof req.query.startDate === 'string' && req.query.startDate.trim()
          ? extractCalendarDateStr(req.query.startDate)
          : getArgentinaWeekMondayStr(now, false);

      const monday = getArgentinaStartOfDayFromStr(mondayStr);
      const weekEnd = getArgentinaStartOfDayFromStr(addDaysToDateStr(mondayStr, 7));

      // Leer módulos activos del usuario
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { enabledModules: true },
      });
      let activeModules: string[] = ['HABITS', 'TASKS', 'PLANNER'];
      try {
        if (user?.enabledModules) {
          activeModules = typeof user.enabledModules === 'string'
            ? JSON.parse(user.enabledModules)
            : user.enabledModules;
        }
      } catch (e) {}
      const hasAcademic = activeModules.includes('ACADEMIC');
      const hasWork = activeModules.includes('WORK') || activeModules.includes('PROJECTS');

      // a) Exámenes de la base de datos por userId (cargar todos los futuros aunque falten meses)
      const allExams = await prisma.exam.findMany({
        where: { userId },
        orderBy: { date: 'asc' },
      });

      const enrichedExams = allExams.map((e) => ({
        id: e.id,
        subject: e.subject,
        type: e.type,
        date: e.date,
        dateStr: extractCalendarDateStr(e.date),
        weight: e.weight,
        daysRemaining: getArgentinaDiffDays(e.date, now),
      }));

      const examsThisWeek = enrichedExams.filter((e) => {
        const d = new Date(e.date);
        return d >= monday && d < weekEnd;
      });

      const upcomingExams = enrichedExams.filter((e) => e.daysRemaining >= 0);
      const upcomingExams35Days = upcomingExams.filter((e) => e.daysRemaining <= 35);

      // b) Rutinas fijas activas del usuario
      const routines = await prisma.fixedRoutine.findMany({
        where: { userId },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      });

      // c) Definiciones de hábitos del usuario
      const habitDefinitions = await prisma.habitDefinition.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });

      // d) Tareas pendientes para foco de trabajo / proyectos
      const pendingTasks = hasWork
        ? await prisma.projectTask.findMany({
            where: { userId, status: { not: 'DONE' } },
            orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
          })
        : [];

      const defaultClasses = routines
        .filter((r) => r.category === Category.ACADEMIC || r.title.toLowerCase().includes('cursad'))
        .map((r) => {
          const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
          return {
            id: r.id,
            day: dayNames[r.dayOfWeek] || 'Lunes',
            dayOfWeek: r.dayOfWeek,
            time: `${r.startTime} - ${r.endTime}`,
            startTime: r.startTime,
            endTime: r.endTime,
            subject: r.title.replace(/^Cursado:\s*/i, ''),
            title: r.title,
            category: r.category,
            active: true,
          };
        });

      const gymRoutines = routines.filter(
        (r) => r.category === Category.FITNESS && !r.title.toLowerCase().includes('correr')
      );
      const gymDays = Array.from(new Set(gymRoutines.map((r) => r.dayOfWeek))).sort((a, b) => a - b);
      const runningRoutines = routines.filter((r) => r.title.toLowerCase().includes('correr'));
      const runningDays = Array.from(new Set(runningRoutines.map((r) => r.dayOfWeek))).sort((a, b) => a - b);

      const sundayRitual = await buildSundayRitualStatus(userId, now);

      return res.json({
        startDate: mondayStr,
        enabledModules: activeModules,
        hasAcademic,
        hasWork,
        examsThisWeek,
        upcomingExams,
        upcomingExams35Days,
        fixedRoutines: routines,
        habitDefinitions,
        pendingTasks,
        defaultClasses,
        gymDays,
        runningDays,
        sundayRitual,
      });
    } catch (error: any) {
      console.error('Error in getPreCheck:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * GET /api/planner/summary
   * Retorna horas reales vs planificadas de estudio, ratio de hábitos de los últimos 7 días y veredicto.
   */
  public static async getWeeklySummary(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      // 1. Obtener slots del usuario
      const activePlan = await prisma.weeklyPlan.findFirst({
        where: { isActive: true },
        include: {
          slots: {
            where: { userId },
          },
        },
      });

      const slots = activePlan ? activePlan.slots : await prisma.plannedSlot.findMany({
        where: {
          userId,
          start: { gte: sevenDaysAgo },
        },
      });

      // Calcular horas planificadas vs reales de ACADEMIC
      let plannedMinutes = 0;
      let completedMinutes = 0;

      for (const slot of slots) {
        if (slot.category === Category.ACADEMIC) {
          const duration = Math.round((new Date(slot.end).getTime() - new Date(slot.start).getTime()) / (1000 * 60));
          plannedMinutes += duration;
          if (slot.status === SlotStatus.COMPLETED) {
            completedMinutes += duration;
          }
        }
      }

      const plannedStudyHours = Number((plannedMinutes / 60).toFixed(1));
      const completedStudyHours = Number((completedMinutes / 60).toFixed(1));
      const studyHoursRatio = plannedStudyHours > 0 ? Number((completedStudyHours / plannedStudyHours).toFixed(2)) : 0;

      // 2. Ratio de hábitos en los últimos 7 días (normalizado a Argentina UTC-3)
      const sevenDaysDateOnly = dateStrToDbDate(addDaysToDateStr(getArgentinaDateStr(now), -7));

      const habitLogs = await prisma.habitLog.findMany({
        where: {
          userId,
          date: { gte: sevenDaysDateOnly },
          completed: true,
        },
      });

      const habitsCompleted = habitLogs.length;
      const expectedHabits = 28;
      const consistencyRate = Math.min(100, Math.round((habitsCompleted / expectedHabits) * 100));

      let verdict = 'Regular';
      if (consistencyRate >= 75 && (studyHoursRatio >= 0.7 || plannedStudyHours === 0)) {
        verdict = 'Excelente';
      } else if (consistencyRate < 45 || (studyHoursRatio < 0.35 && plannedStudyHours > 5)) {
        verdict = 'Crítico';
      }

      return res.json({
        verdict,
        consistencyRate,
        habitsCompleted,
        plannedStudyHours,
        completedStudyHours,
        studyHoursRatio,
      });
    } catch (error: any) {
      console.error('Error in getWeeklySummary:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * POST /api/planner/save-guided-week
   * Guarda de forma guiada los bloques de la semana definidos día a día por el usuario,
   * reemplazando los PlannedSlot actuales y sincronizando los módulos correspondientes.
   */
  public static async saveGuidedWeek(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const { blocks, startDate } = req.body || {};
      if (!Array.isArray(blocks)) {
        return res.status(400).json({ error: 'blocks debe ser un arreglo de bloques' });
      }

      const now = new Date();
      // Calcular fecha de inicio de semana (Lunes en America/Argentina/Mendoza)
      const mondayStr =
        typeof startDate === 'string' && startDate.trim()
          ? extractCalendarDateStr(startDate)
          : getArgentinaWeekMondayStr(now, false);

      const planStart = getArgentinaStartOfDayFromStr(mondayStr);
      const planEnd = getArgentinaStartOfDayFromStr(addDaysToDateStr(mondayStr, 7));

      const result = await prisma.$transaction(async (tx) => {
        // 1. Obtener o crear weeklyPlan para la semana seleccionada y mantenerlo activo
        let weeklyPlan = await tx.weeklyPlan.findFirst({
          where: {
            startDate: { gte: planStart, lt: planEnd },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (!weeklyPlan) {
          weeklyPlan = await tx.weeklyPlan.create({
            data: {
              startDate: planStart,
              endDate: planEnd,
              isActive: true,
            },
          });
        } else if (!weeklyPlan.isActive) {
          weeklyPlan = await tx.weeklyPlan.update({
            where: { id: weeklyPlan.id },
            data: { isActive: true },
          });
        }

        // Reemplazar los PlannedSlot de la semana seleccionada del userId
        await tx.plannedSlot.deleteMany({
          where: {
            userId,
            start: { gte: planStart, lt: planEnd },
          },
        });

        // Cargar usuario para gestionar enabledModules
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: { enabledModules: true },
        });

        const modulesSet = new Set<string>(['HABITS', 'TASKS', 'PLANNER']);
        if (user?.enabledModules) {
          try {
            const parsed = typeof user.enabledModules === 'string'
              ? JSON.parse(user.enabledModules)
              : user.enabledModules;
            if (Array.isArray(parsed)) parsed.forEach((m) => modulesSet.add(String(m)));
          } catch {}
        }

        const createdItems = {
          habits: [] as string[],
          tasks: [] as string[],
          subjects: [] as string[],
          routines: [] as string[],
        };

        const insertedSlots: any[] = [];

        // 2. Procesar cada bloque recibido
        for (const b of blocks) {
          if (!b.title || !b.startTime || !b.endTime) continue;
          const dayOfWeek = typeof b.dayOfWeek === 'number' ? b.dayOfWeek : 1;
          const dayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
          const blockDateStr = addDaysToDateStr(mondayStr, dayOffset);

          const bStart = buildArgentinaDateTime(blockDateStr, b.startTime);
          const bEnd = buildArgentinaDateTime(blockDateStr, b.endTime);

          const category = normalizeCategory(b.category);
          const cleanTitle = b.title.trim();

          // Inserción en PlannedSlot
          const createdSlot = await tx.plannedSlot.upsert({
            where: {
              userId_dayOfWeek_startTime: {
                userId,
                dayOfWeek,
                startTime: b.startTime,
              },
            },
            update: {
              weeklyPlanId: weeklyPlan.id,
              title: cleanTitle,
              category,
              subject: category === Category.ACADEMIC ? cleanTitle.replace(/^cursad[oa]:?\s*/i, '') : null,
              start: bStart,
              end: bEnd,
              status: SlotStatus.PENDING,
              isAutoSlot: false,
            },
            create: {
              userId,
              weeklyPlanId: weeklyPlan.id,
              title: cleanTitle,
              category,
              subject: category === Category.ACADEMIC ? cleanTitle.replace(/^cursad[oa]:?\s*/i, '') : null,
              dayOfWeek,
              startTime: b.startTime,
              start: bStart,
              end: bEnd,
              status: SlotStatus.PENDING,
              isAutoSlot: false,
            },
          });
          insertedSlots.push(createdSlot);

          // Si isRecurring === true -> upsert en FixedRoutine
          if (b.isRecurring !== false) {
            await tx.fixedRoutine.upsert({
              where: {
                userId_dayOfWeek_startTime: {
                  userId,
                  dayOfWeek,
                  startTime: b.startTime,
                },
              },
              update: {
                title: cleanTitle,
                category,
                endTime: b.endTime,
              },
              create: {
                userId,
                title: cleanTitle,
                category,
                dayOfWeek,
                startTime: b.startTime,
                endTime: b.endTime,
                isFlexible: false,
              },
            });
            createdItems.routines.push(`${cleanTitle} (${b.startTime} - ${b.endTime})`);
          }

          // Auto-vinculación al módulo si syncToModule === true
          if (b.syncToModule !== false) {
            if (['WORK', 'ACADEMIC', 'FITNESS', 'READING', 'PROJECTS', 'HOBBIES', 'TRADING'].includes(category)) {
              modulesSet.add(category);
              if (category === Category.TRADING) {
                modulesSet.add('FINANCE');
              }
            }

            // Si category === FITNESS, READING o HOBBIES: verificar / crear HabitDefinition
            if (category === Category.FITNESS || category === Category.READING || category === Category.HOBBIES) {
              modulesSet.add('HABITS');
              const existingHabit = await tx.habitDefinition.findFirst({
                where: {
                  userId,
                  name: { equals: cleanTitle, mode: 'insensitive' },
                },
              });
              if (!existingHabit) {
                const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 30);
                const key = `${slug}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
                await tx.habitDefinition.create({
                  data: {
                    userId,
                    key,
                    name: cleanTitle,
                    category,
                    targetDays: [dayOfWeek],
                    streakDays: 0,
                  },
                });
                createdItems.habits.push(cleanTitle);
              }
            }

            // Si category === PROJECTS o WORK: verificar / crear ProjectTask
            if (category === Category.PROJECTS || category === Category.WORK) {
              modulesSet.add('TASKS');
              const systemName = category === Category.PROJECTS ? 'Proyectos' : 'Trabajo';
              const existingTask = await tx.projectTask.findFirst({
                where: {
                  userId,
                  title: { equals: cleanTitle, mode: 'insensitive' },
                },
              });
              if (!existingTask) {
                await tx.projectTask.create({
                  data: {
                    userId,
                    title: cleanTitle,
                    system: systemName,
                    status: 'TODO',
                    priority: 'IMPORTANT',
                  },
                });
                createdItems.tasks.push(cleanTitle);
              }
            }

            // Si category === ACADEMIC: asegurar AcademicSubject y módulo ACADEMIC
            if (category === Category.ACADEMIC) {
              modulesSet.add('ACADEMIC');
              const subjectName = cleanTitle.replace(/^cursad[oa]:?\s*/i, '');
              const existingSubject = await tx.academicSubject.findFirst({
                where: { name: { equals: subjectName, mode: 'insensitive' } },
              });
              if (!existingSubject) {
                await tx.academicSubject.create({
                  data: {
                    name: subjectName,
                  },
                });
                createdItems.subjects.push(subjectName);
              }
            }
          }
        }

        // Actualizar enabledModules del usuario y marcar onboarding completado
        const updatedUser = await tx.user.update({
          where: { id: userId },
          data: {
            hasCompletedOnboarding: true,
            enabledModules: JSON.stringify(Array.from(modulesSet)),
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            plan: true,
            hasCompletedOnboarding: true,
            enabledModules: true,
          },
        });

        return {
          slotsCount: insertedSlots.length,
          enabledModules: Array.from(modulesSet),
          createdItems,
          user: updatedUser,
        };
      });

      return res.json({
        success: true,
        message: 'Semana guiada guardada con éxito',
        ...result,
      });
    } catch (error: any) {
      console.error('Error in saveGuidedWeek:', error);
      return res.status(500).json({ error: error.message || 'Error al guardar la semana guiada' });
    }
  }

  /**
   * POST /api/planner/generate
   * Genera el plan semanal dinámico impulsado por los enabledModules, rutinas y prioridades reales del usuario.
   * Sin bloques fijos hardcodeados.
   */
  public static async generateWeeklyPlan(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const {
        startDate,
        dayStartHour = 8,
        dayEndHour = 22,
        customWeekEvents,
        specialEvent,
        routinesConfig,
        classesConfig,
        habitsConfig,
        workConfig,
        studyWeights,
      } = req.body || {};

      const now = new Date();
      const mondayStr =
        typeof startDate === 'string' && startDate.trim()
          ? extractCalendarDateStr(startDate)
          : getArgentinaWeekMondayStr(now, false);

      const planStart = getArgentinaStartOfDayFromStr(mondayStr);
      const planEnd = getArgentinaStartOfDayFromStr(addDaysToDateStr(mondayStr, 7));

      // Limpiar slots previos del usuario en este rango para evitar duplicados
      await prisma.plannedSlot.deleteMany({
        where: {
          userId,
          start: { gte: planStart, lt: planEnd },
        },
      });

      // Desactivar planes anteriores
      await prisma.weeklyPlan.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      // Obtener módulos activos del usuario
      const userRecord = await prisma.user.findUnique({
        where: { id: userId },
        select: { enabledModules: true },
      });
      let activeModules: string[] = ['HABITS', 'TASKS', 'PLANNER'];
      try {
        if (userRecord?.enabledModules) {
          activeModules = typeof userRecord.enabledModules === 'string'
            ? JSON.parse(userRecord.enabledModules)
            : userRecord.enabledModules;
        }
      } catch (e) {}

      const hasAcademic = activeModules.includes('ACADEMIC');
      const hasWork = activeModules.includes('WORK') || activeModules.includes('PROJECTS');

      // Helper para filtrado estricto por módulos habilitados del usuario
      const isCategoryEnabled = (cat: Category): boolean => {
        if (cat === Category.PERSONAL || cat === Category.REST) return true;
        return activeModules.includes(cat);
      };

      // Crear nuevo plan semanal
      const plan = await prisma.weeklyPlan.create({
        data: {
          startDate: planStart,
          endDate: planEnd,
          isActive: true,
        },
      });

      // Cargar entidades reales del usuario
      const routines = await prisma.fixedRoutine.findMany({ where: { userId } });
      const habitDefs = await prisma.habitDefinition.findMany({ where: { userId } });
      const exams = hasAcademic
        ? await prisma.exam.findMany({ where: { userId }, orderBy: { date: 'asc' } })
        : [];
      const allTasks = hasWork
        ? await prisma.projectTask.findMany({
            where: { userId, status: { not: 'DONE' } },
            orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
          })
        : [];

      // Reordenar tareas si el usuario especificó prioridades en el wizard
      if (Array.isArray(workConfig?.prioritizedTaskIds) && workConfig.prioritizedTaskIds.length > 0) {
        const prioIds = workConfig.prioritizedTaskIds;
        allTasks.sort((a, b) => {
          const aPrio = prioIds.indexOf(a.id);
          const bPrio = prioIds.indexOf(b.id);
          if (aPrio !== -1 && bPrio !== -1) return aPrio - bPrio;
          if (aPrio !== -1) return -1;
          if (bPrio !== -1) return 1;
          return 0;
        });
      }

      const slotsToInsert: any[] = [];

      // Límite horario estricto: por defecto 07:30 AM (piso mínimo absoluto: nunca inferior a 07:00 AM)
      let startHour = 7;
      let startMinute = 30;
      if (typeof dayStartHour === 'number' && !isNaN(dayStartHour)) {
        const safeHour = Math.max(7, Math.min(12, dayStartHour));
        startHour = Math.floor(safeHour);
        startMinute = Math.round((safeHour % 1) * 60);
      } else if (typeof dayStartHour === 'string' && dayStartHour.includes(':')) {
        const [sh, sm] = dayStartHour.split(':').map(Number);
        if (!isNaN(sh)) {
          const safeHour = Math.max(7, Math.min(12, sh));
          startHour = safeHour;
          startMinute = sm || 0;
        }
      }
      const dayStartMinutes = startHour * 60 + startMinute;

      // Horario de cierre del día: por defecto 22:00
      const endHour = typeof dayEndHour === 'number' && !isNaN(dayEndHour)
        ? Math.max(startHour + 1, Math.min(23, dayEndHour))
        : 22;

      // Iterar por los 7 días de la semana (Lunes a Domingo en America/Argentina/Mendoza)
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const dateStr = addDaysToDateStr(mondayStr, dayOffset);
        const currentDay = getArgentinaStartOfDayFromStr(dateStr);
        const dayOfWeek = getArgentinaParts(currentDay).dayOfWeek; // 0=Dom, 1=Lun, ..., 6=Sáb
        const busyIntervals: Array<{ start: Date; end: Date; title?: string }> = [];

        // Límites operativos del día para agendamiento de bloques
        const dayStart = buildArgentinaDateTime(
          dateStr,
          `${String(startHour).padStart(2, '0')}:${String(startMinute).padStart(2, '0')}`
        );
        const dayEnd = buildArgentinaDateTime(dateStr, `${String(endHour).padStart(2, '0')}:00`);

        const isOverlapping = (s: Date, e: Date) => {
          return busyIntervals.some((b) => s < b.end && e > b.start);
        };

        // 1. Bloqueos Puntuales / Eventos Especiales de la semana
        const dayCustomEvents = (Array.isArray(customWeekEvents) ? customWeekEvents : []).filter((ev) => {
          if (!ev || !ev.startTime || !ev.endTime) return false;
          if (ev.date && ev.date === dateStr) return true;
          if (typeof ev.dayOfWeek === 'number' && ev.dayOfWeek === dayOfWeek) return true;
          return false;
        });

        for (const ev of dayCustomEvents) {
          const [sH, sM] = ev.startTime.split(':').map(Number);
          const [eH, eM] = ev.endTime.split(':').map(Number);
          const eStart = new Date(currentDay);
          eStart.setHours(sH || 0, sM || 0, 0, 0);
          const eEnd = new Date(currentDay);
          eEnd.setHours(eH || 0, eM || 0, 0, 0);

          if (eEnd > eStart) {
            slotsToInsert.push({
              weeklyPlanId: plan.id,
              userId,
              title: ev.title || 'Bloqueo Puntual',
              category: normalizeCategory(ev.category),
              subject: null,
              start: eStart,
              end: eEnd,
              status: SlotStatus.PENDING,
              isAutoSlot: false,
            });
            busyIntervals.push({ start: eStart, end: eEnd, title: ev.title });
          }
        }

        // Compatibilidad con specialEvent
        if (specialEvent && specialEvent.active !== false && specialEvent.date) {
          const matchDate = specialEvent.date === dateStr ||
            (typeof specialEvent.date === 'string' && specialEvent.date.toLowerCase().includes(['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'][dayOfWeek]));
          if (matchDate) {
            const [sH, sM] = (specialEvent.startTime || '13:00').split(':').map(Number);
            const [eH, eM] = (specialEvent.endTime || '20:00').split(':').map(Number);
            const spStart = new Date(currentDay);
            spStart.setHours(sH, sM, 0, 0);
            const spEnd = new Date(currentDay);
            spEnd.setHours(eH, eM, 0, 0);
            if (spEnd > spStart) {
              slotsToInsert.push({
                weeklyPlanId: plan.id,
                userId,
                title: specialEvent.reason || 'Viaje / Evento Especial',
                category: Category.PERSONAL,
                subject: null,
                start: spStart,
                end: spEnd,
                status: SlotStatus.PENDING,
                isAutoSlot: false,
              });
              busyIntervals.push({ start: spStart, end: spEnd, title: specialEvent.reason });
            }
          }
        }

        // 2. Rutinas Fijas actuales del usuario (FixedRoutine)
        const dayRoutines = routines.filter((r) => r.dayOfWeek === dayOfWeek);
        const seenRoutineKeys = new Set<string>();

        for (const r of dayRoutines) {
          // Deduplicación en memoria por dayOfWeek-startTime-title
          const rKey = `${r.dayOfWeek}-${r.startTime}-${r.title.trim().toLowerCase()}`;
          if (seenRoutineKeys.has(rKey)) continue;
          seenRoutineKeys.add(rKey);

          // Filtrado estricto por módulos: si la categoría no está habilitada en user.enabledModules, ignorar
          if (!isCategoryEnabled(r.category)) continue;

          if (Array.isArray(routinesConfig)) {
            const match = routinesConfig.find((rc: any) => rc.id === r.id);
            if (match && match.active === false) continue;
          }

          if (r.category === Category.ACADEMIC && Array.isArray(classesConfig)) {
            const matchCls = classesConfig.find((cc: any) => cc.id === r.id);
            if (matchCls && matchCls.active === false) continue;
          }

          const [sH, sM] = r.startTime.split(':').map(Number);
          const [eH, eM] = r.endTime.split(':').map(Number);
          const rStart = new Date(currentDay);
          rStart.setHours(sH || 0, sM || 0, 0, 0);
          const rEnd = new Date(currentDay);
          rEnd.setHours(eH || 0, eM || 0, 0, 0);

          if (rEnd > rStart && !isOverlapping(rStart, rEnd)) {
            slotsToInsert.push({
              weeklyPlanId: plan.id,
              userId,
              title: r.title,
              category: r.category,
              subject: r.category === Category.ACADEMIC ? r.title.replace(/^Cursado:\s*/i, '') : null,
              start: rStart,
              end: rEnd,
              status: SlotStatus.PENDING,
              isAutoSlot: false,
            });
            busyIntervals.push({ start: rStart, end: rEnd, title: r.title });
          }
        }

        // 3. Exámenes del día (solo si ACADEMIC está activo)
        if (hasAcademic) {
          const examOnDay = exams.find((e) => extractCalendarDateStr(e.date) === dateStr);

          if (examOnDay) {
            const exStart = new Date(currentDay);
            exStart.setHours(8, 0, 0, 0);
            const exEnd = new Date(currentDay);
            exEnd.setHours(12, 0, 0, 0);

            if (!isOverlapping(exStart, exEnd)) {
              slotsToInsert.push({
                weeklyPlanId: plan.id,
                userId,
                title: `Examen: ${examOnDay.subject} (${examOnDay.type})`,
                category: Category.ACADEMIC,
                subject: examOnDay.subject,
                start: exStart,
                end: exEnd,
                status: SlotStatus.PENDING,
                isAutoSlot: false,
              });
              busyIntervals.push({ start: exStart, end: exEnd, title: `Examen ${examOnDay.subject}` });
            }
          }
        }

        // 4. Hábitos con Duración Definida (NO micro-hábitos de checklist)
        const isChecklistHabit = (name: string, duration?: number): boolean => {
          if (duration === 0) return true;
          const lower = (name || '').toLowerCase();
          const checklistKeywords = [
            'agua',
            'despertar',
            'despierto',
            'despertarme',
            'wake',
            'water',
            'vitamina',
            'vitaminas',
            'tender cama',
            'hacer la cama',
            'cama',
            'dientes',
            'cepillar',
            'creatina',
            'pastilla',
            'pastillas',
            'suplemento',
            'suplementos',
            'meditar',
            'meditación',
            'desconexión digital',
            'desconexion',
            'pantallas',
            'skincare',
            'ordenar escritorio',
          ];
          return checklistKeywords.some((kw) => lower.includes(kw));
        };

        const getHabitDuration = (hab: any): number => {
          if (typeof hab.durationMinutes === 'number' && hab.durationMinutes > 0) return hab.durationMinutes;
          if (typeof hab.duration === 'number' && hab.duration > 0) return hab.duration;
          const lower = (hab.name || '').toLowerCase();
          const cat = normalizeCategory(hab.category);
          if (cat === Category.FITNESS || lower.includes('gimnas') || lower.includes('fuerza') || lower.includes('gym')) {
            return 75; // 60-90 min (75m estándar)
          }
          if (lower.includes('corr') || lower.includes('cardio') || lower.includes('run')) {
            return 45; // 45 min
          }
          if (cat === Category.READING || lower.includes('lectur') || lower.includes('libro')) {
            return 30; // 30 min
          }
          if (lower.includes('deport') || lower.includes('fútbol') || lower.includes('rugby') || lower.includes('entren')) {
            return 60; // 60 min
          }
          return 0;
        };

        const activeHabits = (Array.isArray(habitsConfig) && habitsConfig.length > 0)
          ? habitsConfig.filter((h: any) => h.active !== false && (Array.isArray(h.targetDays) && h.targetDays.length > 0 ? h.targetDays.includes(dayOfWeek) : true))
          : habitDefs.filter((hd) => Array.isArray(hd.targetDays) && hd.targetDays.length > 0 ? hd.targetDays.includes(dayOfWeek) : true);

        // Filtrar micro-hábitos tipo checklist para que NO se inserten en la grilla horaria
        const timeBlockHabits = activeHabits.filter((hab) => {
          if (isChecklistHabit(hab.name, hab.durationMinutes || hab.duration)) return false;
          return getHabitDuration(hab) > 0;
        });

        // Máximo 1 vez por día por cada hábito: Set para garantizar unicidad diaria
        const scheduledHabitsToday = new Set<string>();

        for (const hab of timeBlockHabits) {
          const habId = String((hab as any).id || (hab as any).key || '');
          const habName = (hab.name || '').trim().toLowerCase();

          // Verificar si ya fue agendado en este día
          if (habId && scheduledHabitsToday.has(habId)) continue;
          if (habName && scheduledHabitsToday.has(habName)) continue;

          // Filtrado estricto por módulos: ignorar hábitos cuya categoría no esté habilitada
          const habCat = normalizeCategory(hab.category);
          if (!isCategoryEnabled(habCat)) continue;

          const pref = (hab as any).preferredTime || 'MORNING';
          const hDuration = getHabitDuration(hab);

          let hTargetHour = Math.max(startHour, 7);
          let hTargetMin = startMinute;

          if (typeof pref === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(pref.trim())) {
            const [pH, pM] = pref.trim().split(':').map(Number);
            hTargetHour = Math.max(startHour, pH);
            hTargetMin = pH < startHour ? startMinute : pM;
          } else if (pref === 'AFTERNOON') {
            hTargetHour = Math.max(startHour, 18);
            hTargetMin = 0;
          } else if (pref === 'EVENING') {
            hTargetHour = Math.max(startHour, 20);
            hTargetMin = 30;
          }

          let hStart = new Date(currentDay);
          hStart.setHours(hTargetHour, hTargetMin, 0, 0);
          if (hStart < dayStart) {
            hStart = new Date(dayStart);
          }
          let hEnd = new Date(hStart.getTime() + hDuration * 60 * 1000);

          if (isOverlapping(hStart, hEnd) || hEnd > dayEnd) {
            const freeWins = SchedulerService.findFreeWindows(
              currentDay,
              busyIntervals.map((b) => ({
                startTime: `${String(b.start.getHours()).padStart(2, '0')}:${String(b.start.getMinutes()).padStart(2, '0')}`,
                endTime: `${String(b.end.getHours()).padStart(2, '0')}:${String(b.end.getMinutes()).padStart(2, '0')}`,
              })),
              startHour + startMinute / 60,
              endHour
            );

            const fit = freeWins.find((w) => w.durationMinutes >= Math.min(30, hDuration));
            if (fit) {
              hStart = new Date(fit.start.getTime());
              if (hStart < dayStart) hStart = new Date(dayStart);
              hEnd = new Date(hStart.getTime() + Math.min(fit.durationMinutes, hDuration) * 60 * 1000);
            } else {
              continue;
            }
          }

          if (hStart >= dayStart && hEnd <= dayEnd && !isOverlapping(hStart, hEnd)) {
            slotsToInsert.push({
              weeklyPlanId: plan.id,
              userId,
              title: hab.name,
              category: habCat,
              subject: null,
              start: hStart,
              end: hEnd,
              status: SlotStatus.PENDING,
              isAutoSlot: false,
            });
            busyIntervals.push({ start: hStart, end: hEnd, title: hab.name });
            if (habId) scheduledHabitsToday.add(habId);
            if (habName) scheduledHabitsToday.add(habName);
          }
        }

        // 5. Bloques de Trabajo / Proyectos (Deep Work)
        if (hasWork && allTasks.length > 0) {
          const dailyTargetHours = typeof workConfig?.dailyHoursTarget === 'number'
            ? workConfig.dailyHoursTarget
            : (dayOfWeek >= 1 && dayOfWeek <= 5 ? 3 : 1.5);

          let allocatedWorkMin = 0;
          const maxWorkMin = dailyTargetHours * 60;

          const freeForWork = SchedulerService.findFreeWindows(
            currentDay,
            busyIntervals.map((b) => ({
              startTime: `${String(b.start.getHours()).padStart(2, '0')}:${String(b.start.getMinutes()).padStart(2, '0')}`,
              endTime: `${String(b.end.getHours()).padStart(2, '0')}:${String(b.end.getMinutes()).padStart(2, '0')}`,
            })),
            startHour + startMinute / 60,
            endHour
          );

          let taskIdx = 0;
          for (const win of freeForWork) {
            if (allocatedWorkMin >= maxWorkMin) break;
            if (win.durationMinutes < 45) continue;

            const duration = Math.min(win.durationMinutes, 90, maxWorkMin - allocatedWorkMin);
            if (duration < 45) break;

            const t = allTasks[taskIdx % allTasks.length];
            taskIdx++;

            const wStart = new Date(win.start.getTime());
            if (wStart < dayStart) wStart.setTime(dayStart.getTime());
            const wEnd = new Date(wStart.getTime() + duration * 60 * 1000);
            if (wEnd > dayEnd) break;

            slotsToInsert.push({
              weeklyPlanId: plan.id,
              userId,
              title: t.system ? `Foco [${t.system}]: ${t.title}` : `Deep Work: ${t.title}`,
              category: Category.WORK,
              subject: null,
              start: wStart,
              end: wEnd,
              status: SlotStatus.PENDING,
              isAutoSlot: true,
            });
            busyIntervals.push({ start: wStart, end: wEnd, title: t.title });
            allocatedWorkMin += duration;
          }
        }

        // 6. Estudio Preventivo Inteligente (SOLO si ACADEMIC está activo y hay exámenes)
        if (hasAcademic && exams.length > 0) {
          const priorities = SchedulerService.calculateExamPriorities(exams, currentDay);
          if (Object.keys(priorities).length > 0) {
            const freeForStudy = SchedulerService.findFreeWindows(
              currentDay,
              busyIntervals.map((b) => ({
                startTime: `${String(b.start.getHours()).padStart(2, '0')}:${String(b.start.getMinutes()).padStart(2, '0')}`,
                endTime: `${String(b.end.getHours()).padStart(2, '0')}:${String(b.end.getMinutes()).padStart(2, '0')}`,
              })),
              startHour + startMinute / 60,
              endHour
            );

            const allocated = SchedulerService.allocateStudyToWindows(freeForStudy, studyWeights || priorities);
            // Máximo 2 bloques de estudio al día para no sobrecargar
            for (const sSlot of allocated.slice(0, 2)) {
              if (sSlot.start < dayStart || sSlot.end > dayEnd) continue;
              slotsToInsert.push({
                weeklyPlanId: plan.id,
                userId,
                title: sSlot.title,
                category: Category.ACADEMIC,
                subject: sSlot.subject,
                start: sSlot.start,
                end: sSlot.end,
                status: SlotStatus.PENDING,
                isAutoSlot: true,
              });
              busyIntervals.push({ start: sSlot.start, end: sSlot.end, title: sSlot.title });
            }
          }
        }
      }

      if (slotsToInsert.length > 0) {
        await prisma.plannedSlot.createMany({
          data: slotsToInsert,
        });
      }

      const fullPlan = await prisma.weeklyPlan.findUnique({
        where: { id: plan.id },
        include: {
          slots: {
            where: { userId },
            orderBy: { start: 'asc' },
          },
        },
      });

      return res.json({
        success: true,
        plan: fullPlan,
        totalSlots: slotsToInsert.length,
      });
    } catch (error: any) {
      console.error('Error in generateWeeklyPlan:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * GET /api/dashboard
   * Retorna exámenes ordenados con días restantes calculados, agenda de hoy, hábitos del día y progreso académico.
   */
  public static async getDashboardData(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const now = new Date();
      const argParts = getArgentinaParts(now);
      const startOfDay = getArgentinaStartOfDay(now);
      const endOfDay = getArgentinaEndOfDay(now);
      const dateOnly = getArgentinaDbDate(now);

      // 0. Módulos activos del usuario
      const userRecord = await prisma.user.findUnique({
        where: { id: userId },
        select: { enabledModules: true },
      });
      let activeModules: string[] = ['HABITS', 'TASKS', 'PLANNER'];
      try {
        if (userRecord?.enabledModules) activeModules = JSON.parse(userRecord.enabledModules);
      } catch (e) {}
      const hasAcademic = activeModules.includes('ACADEMIC');

      // 1. Exámenes ordenados exclusivamente del usuario (solo si el módulo ACADEMIC está activo)
      const rawExams = hasAcademic
        ? await prisma.exam.findMany({
            where: { userId },
            orderBy: { date: 'asc' },
          })
        : [];

      const allExamsEnriched = rawExams.map((exam) => {
        const daysRemaining = getArgentinaDiffDays(exam.date, now);
        return {
          ...exam,
          daysRemaining,
        };
      });
      const exams = allExamsEnriched.filter((e) => e.daysRemaining >= 0);

      // 2. Slots semanales de la semana actual o plan activo para este usuario
      const currentMondayStr = getArgentinaWeekMondayStr(now, false);
      const currentWeekStart = getArgentinaStartOfDayFromStr(currentMondayStr);
      const currentWeekEnd = getArgentinaStartOfDayFromStr(addDaysToDateStr(currentMondayStr, 7));

      let userWeekSlots = await prisma.plannedSlot.findMany({
        where: {
          userId,
          start: { gte: currentWeekStart, lt: currentWeekEnd },
        },
        orderBy: { start: 'asc' },
      });

      const activePlan = await prisma.weeklyPlan.findFirst({
        where: { isActive: true },
        include: {
          slots: {
            where: { userId },
            orderBy: { start: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (userWeekSlots.length === 0 && activePlan?.slots) {
        userWeekSlots = activePlan.slots;
      }

      // Agenda de hoy a partir de los slots del usuario
      let todayAgenda = userWeekSlots.filter((slot) => {
        const sTime = new Date(slot.start).getTime();
        return sTime >= startOfDay.getTime() && sTime <= endOfDay.getTime();
      });

      // Auditoría: Miércoles sin slot GYM de Gimnasio
      todayAgenda = todayAgenda.filter((slot) => {
        const d = getArgentinaParts(new Date(slot.start)).dayOfWeek;
        if (d === 3 && slot.title.toLowerCase().includes('gimnasio')) {
          return false;
        }
        return true;
      });

      // 3. Hábitos de hoy del usuario (UTC-3 Argentina) enriquecidos con HabitDefinition
      const [habitDefinitions, todayHabitLogs, allHabitLogs, userRoutinesForHabits] = await Promise.all([
        prisma.habitDefinition.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.habitLog.findMany({
          where: {
            userId,
            date: dateOnly,
          },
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

      const todayLogMap = new Map(todayHabitLogs.map((l) => [l.habitKey, l]));
      const routineTitleSet = new Set(userRoutinesForHabits.map((r) => r.title.trim().toLowerCase()));
      const logsByHabitKey = new Map<string, typeof allHabitLogs>();
      for (const l of allHabitLogs) {
        const list = logsByHabitKey.get(l.habitKey) || [];
        list.push(l);
        logsByHabitKey.set(l.habitKey, list);
      }

      const { serializeHabitDefinition } = await import('./habits.controller');
      const habitsToday = habitDefinitions.map((hd) => {
        const serialized = serializeHabitDefinition(
          hd,
          logsByHabitKey.get(hd.key) || [],
          routineTitleSet,
          argParts.dateStr
        );
        const todayLog = todayLogMap.get(hd.key);
        const isTargetToday =
          !Array.isArray(hd.targetDays) || hd.targetDays.length === 0 || hd.targetDays.includes(argParts.dayOfWeek);
        return {
          ...serialized,
          habitKey: hd.key,
          label: hd.name,
          completed: Boolean(todayLog?.completed),
          isFrozen: Boolean(todayLog?.isFrozen),
          isTargetToday,
        };
      });

      // 4. Slots semanales sanitizados y auditados
      const rawWeeklySlots = userWeekSlots.length > 0 ? userWeekSlots : todayAgenda;

      const sanitizedWeeklySlots = (rawWeeklySlots || [])
        .map((slot) => ({
          id: slot.id,
          title: slot.title,
          category: slot.category,
          subject: slot.subject || null,
          start: new Date(slot.start).toISOString(),
          end: new Date(slot.end).toISOString(),
          startTime: new Date(slot.start).toISOString(),
          endTime: new Date(slot.end).toISOString(),
          status: slot.status,
          isAutoSlot: Boolean(slot.isAutoSlot),
        }))
        .filter((slot) => {
          const d = getArgentinaParts(new Date(slot.start)).dayOfWeek;
          if (d === 3 && slot.title.toLowerCase().includes('gimnasio')) {
            return false;
          }
          return true;
        });

      // 5. Progreso Académico (Aislado exclusivamente a las materias del usuario y si ACADEMIC está activo)
      let academicProgress: any[] = [];
      if (hasAcademic && allExamsEnriched.length > 0) {
        const userSubjectNames = new Set(allExamsEnriched.map((e) => e.subject.toLowerCase()));
        const allAcademicProgress = await prisma.academicProgress.findMany({
          orderBy: { subject: 'asc' },
        });
        academicProgress = allAcademicProgress.filter((prog) =>
          userSubjectNames.has(prog.subject.toLowerCase())
        );
      }

      // 6. Libro activo del usuario
      const readingBook = await prisma.book.findFirst({
        where: { userId, status: 'READING' },
        orderBy: { updatedAt: 'desc' },
      });

      // 7. Tareas del usuario
      const priorityTasks = await prisma.projectTask.findMany({
        where: { userId, status: { not: 'DONE' } },
        orderBy: { createdAt: 'desc' },
        take: 5,
      });

      // 8. Estado Ritual Dominical (Domingo >= 20:00 ART)
      const sundayRitual = await buildSundayRitualStatus(userId, now);

      return res.json({
        enabledModules: activeModules,
        exams,
        allExams: allExamsEnriched,
        todayAgenda,
        habitsToday,
        weeklySlots: sanitizedWeeklySlots,
        slots: sanitizedWeeklySlots,
        academicProgress,
        readingBook,
        priorityTasks,
        sundayRitual,
        argentinaDate: argParts.dateStr,
      });
    } catch (error: any) {
      console.error('Error in getDashboardData:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * GET /api/planner/current-week
   * Retorna una estructura plana y sanitizada de slots de la semana activa.
   * Si no existe un WeeklyPlan activo o no hay slots, retorna { slots: [] } con HTTP 200.
   */
  public static async getCurrentWeek(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const activePlan = await prisma.weeklyPlan.findFirst({
        where: { isActive: true },
        include: {
          slots: {
            where: { userId },
            orderBy: { start: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      let slots = activePlan?.slots || [];
      if (slots.length === 0) {
        slots = await prisma.plannedSlot.findMany({
          where: { userId },
          orderBy: { start: 'asc' },
        });
      }

      if (!slots || slots.length === 0) {
        return res.status(200).json({
          slots: [],
          weeklySlots: [],
          weeklyPlanId: activePlan ? activePlan.id : null,
          startDate: activePlan ? activePlan.startDate.toISOString() : null,
          endDate: activePlan ? activePlan.endDate.toISOString() : null,
        });
      }

      const sanitizedSlots = slots
        .filter((slot) => {
          const d = getArgentinaParts(new Date(slot.start)).dayOfWeek;
          return !(d === 3 && slot.title.toLowerCase().includes('gimnasio'));
        })
        .map((slot) => ({
          id: slot.id,
          title: slot.title,
          category: slot.category,
          subject: slot.subject || null,
          start: new Date(slot.start).toISOString(),
          end: new Date(slot.end).toISOString(),
          startTime: new Date(slot.start).toISOString(),
          endTime: new Date(slot.end).toISOString(),
          status: slot.status,
          isAutoSlot: Boolean(slot.isAutoSlot),
        }));

      return res.status(200).json({
        slots: sanitizedSlots,
        weeklySlots: sanitizedSlots,
        weeklyPlanId: activePlan?.id || null,
        startDate: activePlan ? activePlan.startDate.toISOString() : null,
        endDate: activePlan ? activePlan.endDate.toISOString() : null,
      });
    } catch (error: any) {
      console.error('Error in getCurrentWeek:', error);
      return res.status(200).json({ slots: [], weeklySlots: [] });
    }
  }

  /**
   * GET /api/calendar
   * Endpoint de calendario con filtrado opcional de fecha y sanitización plana.
   * Retorna siempre HTTP 200 con { slots: [...] } garantizado para el usuario autenticado.
   */
  public static async getCalendar(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const startQuery = req.query.start ? new Date(req.query.start as string) : null;
      const endQuery = req.query.end ? new Date(req.query.end as string) : null;

      let whereClause: any = {
        userId,
      };
      if (startQuery && !isNaN(startQuery.getTime()) && endQuery && !isNaN(endQuery.getTime())) {
        whereClause.start = { gte: startQuery, lte: endQuery };
      }

      let rawSlots = await prisma.plannedSlot.findMany({
        where: whereClause,
        orderBy: { start: 'asc' },
      });

      if (rawSlots.length === 0 && !startQuery) {
        const activePlan = await prisma.weeklyPlan.findFirst({
          where: { isActive: true },
          include: {
            slots: {
              where: { userId },
              orderBy: { start: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (activePlan && activePlan.slots) {
          rawSlots = activePlan.slots;
        }
      }

      const sanitizedSlots = (rawSlots || [])
        .filter((slot) => {
          const d = getArgentinaParts(new Date(slot.start)).dayOfWeek;
          return !(d === 3 && slot.title.toLowerCase().includes('gimnasio'));
        })
        .map((slot) => ({
          id: slot.id,
          title: slot.title,
          category: slot.category,
          subject: slot.subject || null,
          start: new Date(slot.start).toISOString(),
          end: new Date(slot.end).toISOString(),
          startTime: new Date(slot.start).toISOString(),
          endTime: new Date(slot.end).toISOString(),
          status: slot.status,
          isAutoSlot: Boolean(slot.isAutoSlot),
        }));

      const sundayRitual = await buildSundayRitualStatus(userId, new Date());

      return res.status(200).json({
        slots: sanitizedSlots,
        weeklySlots: sanitizedSlots,
        sundayRitual,
      });
    } catch (error: any) {
      console.error('Error in getCalendar:', error);
      return res.status(200).json({ slots: [], weeklySlots: [] });
    }
  }

  /**
   * POST /api/planner/copy-blocks
   * Copia todos los bloques (FixedRoutine y PlannedSlot) de sourceDay a cada targetDay,
   * asignando nuevos IDs únicos para que cada bloque sea editable de forma independiente.
   */
  public static async copyBlocks(req: Request, res: Response) {
    try {
      const authReq = req as AuthenticatedRequest;
      const userId = authReq.userId || authReq.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'No autenticado' });
      }

      const { sourceDay, targetDays, replaceExisting } = req.body || {};

      if (typeof sourceDay !== 'number' || !Number.isInteger(sourceDay) || sourceDay < 0 || sourceDay > 6) {
        return res.status(400).json({ error: 'sourceDay debe ser un entero entre 0 y 6.' });
      }

      if (!Array.isArray(targetDays) || targetDays.length === 0) {
        return res.status(400).json({ error: 'targetDays debe ser un arreglo no vacío de días.' });
      }

      const validTargets = Array.from(
        new Set(
          targetDays.filter(
            (d: unknown): d is number =>
              typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6 && d !== sourceDay
          )
        )
      );

      if (validTargets.length === 0) {
        return res.status(400).json({ error: 'Debe seleccionar al menos un día destino distinto al día origen.' });
      }

      const shouldReplace = Boolean(replaceExisting);

      const result = await prisma.$transaction(async (tx) => {
        const activePlan = await tx.weeklyPlan.findFirst({
          where: { isActive: true },
        });

        const sourceRoutines = await tx.fixedRoutine.findMany({
          where: { userId, dayOfWeek: sourceDay },
          orderBy: { startTime: 'asc' },
        });

        const sourceSlots = await tx.plannedSlot.findMany({
          where: activePlan
            ? { userId, weeklyPlanId: activePlan.id, dayOfWeek: sourceDay }
            : { userId, dayOfWeek: sourceDay },
          orderBy: { start: 'asc' },
        });

        const mondayStr = activePlan?.startDate
          ? getArgentinaDateStr(new Date(activePlan.startDate))
          : getArgentinaWeekMondayStr(new Date(), false);

        let copiedCount = 0;

        if (sourceRoutines.length > 0 || sourceSlots.length > 0) {
          for (const targetDay of validTargets) {
            if (shouldReplace) {
              await tx.fixedRoutine.deleteMany({
                where: { userId, dayOfWeek: targetDay },
              });
              await tx.plannedSlot.deleteMany({
                where: activePlan
                  ? { userId, weeklyPlanId: activePlan.id, dayOfWeek: targetDay }
                  : { userId, dayOfWeek: targetDay },
              });
            }

            // Copiar FixedRoutines con nuevos IDs únicos
            for (const r of sourceRoutines) {
              await tx.fixedRoutine.upsert({
                where: {
                  userId_dayOfWeek_startTime: {
                    userId,
                    dayOfWeek: targetDay,
                    startTime: r.startTime,
                  },
                },
                update: {
                  title: r.title,
                  category: r.category,
                  endTime: r.endTime,
                  isFlexible: r.isFlexible,
                },
                create: {
                  userId,
                  title: r.title,
                  category: r.category,
                  dayOfWeek: targetDay,
                  startTime: r.startTime,
                  endTime: r.endTime,
                  isFlexible: r.isFlexible,
                },
              });
              copiedCount++;
            }

            // Copiar PlannedSlots con nuevos IDs únicos en hora Argentina (UTC-3)
            const dayOffset = targetDay === 0 ? 6 : targetDay - 1;
            const targetDateStr = addDaysToDateStr(mondayStr, dayOffset);

            for (const s of sourceSlots) {
              const sStartParts = getArgentinaParts(new Date(s.start));
              const sEndParts = getArgentinaParts(new Date(s.end));
              const sTime =
                s.startTime ||
                `${String(sStartParts.hour).padStart(2, '0')}:${String(sStartParts.minute).padStart(2, '0')}`;
              const eTime = `${String(sEndParts.hour).padStart(2, '0')}:${String(sEndParts.minute).padStart(2, '0')}`;

              const bStart = buildArgentinaDateTime(targetDateStr, sTime);
              const bEnd = buildArgentinaDateTime(targetDateStr, eTime);

              await tx.plannedSlot.upsert({
                where: {
                  userId_dayOfWeek_startTime: {
                    userId,
                    dayOfWeek: targetDay,
                    startTime: sTime,
                  },
                },
                update: {
                  title: s.title,
                  category: s.category,
                  subject: s.subject,
                  start: bStart,
                  end: bEnd,
                  status: SlotStatus.PENDING,
                  isAutoSlot: s.isAutoSlot,
                },
                create: {
                  userId,
                  weeklyPlanId: activePlan ? activePlan.id : s.weeklyPlanId,
                  title: s.title,
                  category: s.category,
                  subject: s.subject,
                  dayOfWeek: targetDay,
                  startTime: sTime,
                  start: bStart,
                  end: bEnd,
                  status: SlotStatus.PENDING,
                  isAutoSlot: s.isAutoSlot,
                },
              });
              copiedCount++;
            }
          }
        }

        const routines = await tx.fixedRoutine.findMany({
          where: { userId },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        });

        const slots = activePlan
          ? await tx.plannedSlot.findMany({
              where: { userId, weeklyPlanId: activePlan.id },
              orderBy: { start: 'asc' },
            })
          : [];

        return {
          copiedCount,
          routines,
          slots,
        };
      });

      return res.status(200).json({
        success: true,
        sourceDay,
        targetDays: validTargets,
        ...result,
      });
    } catch (error: any) {
      console.error('Error in copyBlocks:', error);
      return res.status(500).json({ error: error.message || 'Error al copiar bloques entre días' });
    }
  }
}
