import { getPaymentConfig, submitPaymentReceipt, getMyPayments, getAdminPayments, approvePayment, toggleUserPlan } from "../controllers/manualBilling.controller";
import { AiOnboardingController } from '../controllers/aiOnboarding.controller';
import { CustomModulesController } from '../controllers/customModules.controller';
import { BooksController } from '../controllers/books.controller';
import { FinanceController } from '../controllers/finance.controller';
import { PortfolioController } from '../controllers/portfolio.controller';
import { Router, Request, Response } from 'express';
import { getHabitsOverview, getBooksOverview, startReadingBook } from '../controllers/catalog.controller';
import { HabitsController } from '../controllers/habits.controller';
import { PlannerController } from '../controllers/planner.controller';
import { exportCalendarFeed } from '../controllers/calendar.controller';
import { sendMorningBriefing, sendSundayRitualReminder } from '../services/telegram.service';
import { prisma } from '../db';
import { Category } from '@prisma/client';
import { requireAuth, requirePlan, AuthenticatedRequest } from '../middlewares/authMiddleware';
import authRoutes from './auth.routes';
import billingRoutes from './billing.routes';
import {
  getArgentinaDiffDays,
  normalizeCalendarDateForStorage,
  extractCalendarDateStr,
} from '../utils/argentinaDate';

export function normalizeCategory(raw?: any): Category {
  if (!raw) return Category.PERSONAL;
  const val = String(raw).trim().toUpperCase();
  if (['ACADEMIA', 'ACADEMIC', 'ESTUDIO', 'ACADEMIC_CLASS', 'STUDY_DEEP'].includes(val)) {
    return Category.ACADEMIC;
  }
  if (['TRABAJO', 'WORK', 'OFICINA'].includes(val)) {
    return Category.WORK;
  }
  if (['TRADING', 'INVERSION', 'INVERSIONES', 'FINANCE', 'FINANZAS', 'MERCADO', 'NYSE'].includes(val)) {
    return Category.TRADING;
  }
  if (['PROYECTOS', 'PROJECTS'].includes(val)) {
    return Category.PROJECTS;
  }
  if (['GIMNASIO', 'DEPORTE', 'FITNESS', 'GYM'].includes(val)) {
    return Category.FITNESS;
  }
  if (['LECTURA', 'READING'].includes(val)) {
    return Category.READING;
  }
  if (['HOBBIES', 'PASATIEMPOS', 'PASATIEMPO'].includes(val)) {
    return Category.HOBBIES;
  }
  if (['DESCANSO', 'REST'].includes(val)) {
    return Category.REST;
  }
  if (val.includes('ACADEM') || val.includes('ESTUD') || val.includes('CURS')) return Category.ACADEMIC;
  if (val.includes('TRABAJ') || val.includes('LABOR') || val.includes('OFICIN')) return Category.WORK;
  if (val.includes('TRAD') || val.includes('INVER') || val.includes('MERCAD')) return Category.TRADING;
  if (val.includes('PROYECT')) return Category.PROJECTS;
  if (val.includes('GIMNAS') || val.includes('DEPOR') || val.includes('FIT') || val.includes('ENTREN') || val.includes('CORR')) return Category.FITNESS;
  if (val.includes('LECT') || val.includes('LIBRO')) return Category.READING;
  if (val.includes('HOBB') || val.includes('PASATIEMP')) return Category.HOBBIES;
  if (val.includes('DESCAN') || val.includes('SUEÑO')) return Category.REST;

  return Category.PERSONAL;
}

const router = Router();

// Sub-routers para Autenticación y Facturación
router.use('/auth', authRoutes);
router.use('/billing', billingRoutes);

// Sincronización en vivo con iCalendar (Google Calendar / Apple Calendar)
// Exclusivo para usuarios con Plan PRO
router.get('/calendar/feed.ics', requireAuth, requirePlan('PRO'), exportCalendarFeed);

// CRUD completo de hábitos, alternancia atómica, Heatmap y Streak Freeze (UTC-3 Argentina)
router.get('/habits', requireAuth, HabitsController.listHabits);
router.post('/habits', requireAuth, HabitsController.createHabit);
router.patch('/habits/:id', requireAuth, HabitsController.updateHabit);
router.delete('/habits/:id', requireAuth, HabitsController.deleteHabit);
router.post('/habits/:id/toggle', requireAuth, HabitsController.toggleHabitById);
router.post('/habits/toggle', requireAuth, HabitsController.toggleHabit);
router.get('/habits/today', requireAuth, HabitsController.getHabitsToday);
router.get('/habits/heatmap', requireAuth, HabitsController.getHabitsHeatmap);
router.post('/habits/freeze', requireAuth, HabitsController.freezeStreakDay);

// Telegram Bot endpoints
router.get('/telegram/status', (req, res) => {
  res.json({
    status: 'online',
    botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_TOKEN !== 'tu_token_aqui'),
    chatIdConfigured: Boolean(process.env.TELEGRAM_CHAT_ID && process.env.TELEGRAM_CHAT_ID !== 'tu_chat_id_aqui'),
    cronSchedule: '5 7 * * * (07:05 AM America/Argentina/Mendoza)',
    sundayRitualCron: '0 22 * * 0 (22:00 Domingo America/Argentina/Mendoza)',
  });
});

router.post('/telegram/briefing/test', requireAuth, requirePlan('PRO'), async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await sendMorningBriefing(undefined, authReq.userId || authReq.user?.id);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/telegram/sunday-ritual/test', requireAuth, requirePlan('PRO'), async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await sendSundayRitualReminder(undefined, authReq.userId || authReq.user?.id);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Endpoints del planificador y métricas
router.get('/planner/pre-check', requireAuth, PlannerController.getPreCheck);
router.get('/planner/summary', requireAuth, PlannerController.getWeeklySummary);
router.post('/planner/generate', requireAuth, PlannerController.generateWeeklyPlan);
router.post('/planner/save-guided-week', requireAuth, PlannerController.saveGuidedWeek);
router.post('/planner/copy-blocks', requireAuth, PlannerController.copyBlocks);
router.get('/planner/current-week', requireAuth, PlannerController.getCurrentWeek);

// Endpoints de Calendario y Agenda Semanal
router.get('/calendar', requireAuth, PlannerController.getCalendar);
router.patch('/calendar/block/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const id = String(req.params.id);
    const { status } = req.body;

    const existing = await prisma.plannedSlot.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Bloque no encontrado' });

    const updated = await prisma.plannedSlot.update({
      where: { id },
      data: {
        status: status === 'COMPLETADO' || status === 'COMPLETED' ? ('COMPLETED' as any) : ('PENDING' as any),
      },
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/calendar/block/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const id = String(req.params.id);
    const existing = await prisma.plannedSlot.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Bloque no encontrado' });

    await prisma.plannedSlot.delete({ where: { id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint principal del Dashboard
router.get('/dashboard', requireAuth, PlannerController.getDashboardData);

// GET /api/academic/subjects
router.get('/academic/subjects', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const normalizeKey = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const extractSubjectFromRoutineTitle = (title: string) =>
      title
        .replace(/^Cursado:\s*/i, '')
        .replace(/^Estudio\s*(Mañana|Tarde|Noche)?:\s*/i, '')
        .trim();

    const [allExams, userRoutines, allSubjects] = await Promise.all([
      prisma.exam.findMany({
        where: { userId },
        orderBy: { date: 'asc' },
      }),
      prisma.fixedRoutine.findMany({
        where: { userId, category: Category.ACADEMIC },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }),
      prisma.academicSubject.findMany({
        orderBy: { name: 'asc' },
      }),
    ]);

    const userSubjectDisplayNames = new Map<string, string>();
    allExams.forEach((e) => {
      const k = normalizeKey(e.subject);
      if (k && !userSubjectDisplayNames.has(k)) {
        userSubjectDisplayNames.set(k, e.subject.trim());
      }
    });
    userRoutines.forEach((r) => {
      const rawName = extractSubjectFromRoutineTitle(r.title);
      const k = normalizeKey(rawName);
      if (k && !userSubjectDisplayNames.has(k)) {
        userSubjectDisplayNames.set(k, rawName);
      }
    });

    if (userSubjectDisplayNames.size === 0) {
      return res.status(200).json([]);
    }

    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const now = new Date();
    const subjectMap = new Map<string, any>();

    for (const subj of allSubjects) {
      const k = normalizeKey(subj.name);
      if (userSubjectDisplayNames.has(k)) {
        subjectMap.set(k, subj);
      }
    }

    const result: any[] = [];
    for (const [normKey, displayName] of userSubjectDisplayNames.entries()) {
      const subj = subjectMap.get(normKey);
      let parsedSyllabus: Array<{ id: number; title: string; completed: boolean }> = [];
      if (subj) {
        if (Array.isArray(subj.syllabus)) {
          parsedSyllabus = subj.syllabus as any;
        } else if (typeof subj.syllabus === 'string') {
          try {
            parsedSyllabus = JSON.parse(subj.syllabus);
          } catch {
            parsedSyllabus = [];
          }
        }
      }

      const exams = allExams
        .filter((e) => normalizeKey(e.subject) === normKey)
        .map((e) => ({
          ...e,
          dateStr: extractCalendarDateStr(e.date),
          daysRemaining: getArgentinaDiffDays(e.date, now),
        }));

      const schedules = userRoutines
        .filter((r) => normalizeKey(extractSubjectFromRoutineTitle(r.title)) === normKey)
        .map((r) => {
          const [h] = r.startTime.split(':').map(Number);
          const shift = h < 13 ? 'Mañana' : h < 19 ? 'Tarde' : 'Noche';
          return {
            id: r.id,
            day: dayNames[r.dayOfWeek] || 'Lunes',
            dayOfWeek: r.dayOfWeek,
            time: `${r.startTime} - ${r.endTime}`,
            shift,
          };
        });

      result.push({
        id: subj?.id || `subj-${normKey}`,
        name: subj?.name || displayName,
        progressPerc: subj?.progressPerc ?? 0,
        syllabus: parsedSyllabus,
        exams,
        schedules,
        createdAt: subj?.createdAt || new Date(),
        updatedAt: subj?.updatedAt || new Date(),
      });
    }

    return res.status(200).json(result);
  } catch (error: any) {
    console.error('Error fetching academic subjects:', error);
    return res.status(500).json({ error: error.message || 'Error al obtener materias' });
  }
});

// PUT /api/academic/syllabus
router.put('/academic/syllabus', requireAuth, async (req, res) => {
  try {
    const { subjectName, syllabus } = req.body;
    if (!subjectName || typeof subjectName !== 'string') {
      return res.status(400).json({ error: 'subjectName es requerido y debe ser un texto' });
    }
    if (!Array.isArray(syllabus)) {
      return res.status(400).json({ error: 'syllabus es requerido y debe ser un arreglo de temas' });
    }

    const trimmedName = subjectName.trim();
    const completedCount = syllabus.filter((t: any) => Boolean(t && t.completed)).length;
    const progressPerc = syllabus.length > 0 ? Math.round((completedCount / syllabus.length) * 100) : 0;

    const updated = await prisma.academicSubject.upsert({
      where: { name: trimmedName },
      update: {
        syllabus,
        progressPerc,
      },
      create: {
        name: trimmedName,
        syllabus,
        progressPerc,
      },
    });

    await prisma.academicProgress.upsert({
      where: { subject: trimmedName },
      update: { progressPerc },
      create: { subject: trimmedName, progressPerc },
    });

    let parsedSyllabus = [];
    if (Array.isArray(updated.syllabus)) {
      parsedSyllabus = updated.syllabus;
    } else if (typeof updated.syllabus === 'string') {
      try {
        parsedSyllabus = JSON.parse(updated.syllabus);
      } catch {
        parsedSyllabus = [];
      }
    }

    return res.status(200).json({
      id: updated.id,
      name: updated.name,
      progressPerc: updated.progressPerc,
      syllabus: parsedSyllabus,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });
  } catch (error: any) {
    console.error('Error updating academic syllabus:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar el temario' });
  }
});

// POST /api/academic/subject
router.post('/academic/subject', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const { name, scheduleDay, scheduleTime, examType, examDate, weight, progressPerc } = req.body;
    if (!name || typeof name !== 'string') {
      return res.status(400).json({ error: 'El nombre de la materia es requerido' });
    }

    const trimmedName = name.trim();

    const progress = await prisma.academicProgress.upsert({
      where: { subject: trimmedName },
      update: {},
      create: {
        subject: trimmedName,
        progressPerc: typeof progressPerc === 'number' ? progressPerc : 0,
      },
    });

    await prisma.academicSubject.upsert({
      where: { name: trimmedName },
      update: {},
      create: {
        name: trimmedName,
        progressPerc: typeof progressPerc === 'number' ? progressPerc : 0,
        syllabus: [],
      },
    });

    let createdExam = null;
    if (examType && examDate) {
      const normalizedExamDate = normalizeCalendarDateForStorage(examDate);
      createdExam = await prisma.exam.create({
        data: {
          userId,
          subject: trimmedName,
          type: String(examType),
          date: normalizedExamDate,
          weight: typeof weight === 'number' ? weight : parseFloat(weight) || 1.0,
        },
      });
    }

    let createdRoutine = null;
    if (scheduleDay && scheduleTime) {
      const times = String(scheduleTime).split('-');
      const startTime = times[0]?.trim() || '08:00';
      const endTime = times[1]?.trim() || '12:00';
      const dayMap: Record<string, number> = {
        domingo: 0,
        lunes: 1,
        martes: 2,
        miercoles: 3,
        miércoles: 3,
        jueves: 4,
        viernes: 5,
        sabado: 6,
        sábado: 6,
      };
      const dayInt = typeof scheduleDay === 'number' ? scheduleDay : (dayMap[String(scheduleDay).toLowerCase()] ?? 1);

      createdRoutine = await prisma.fixedRoutine.upsert({
        where: {
          userId_dayOfWeek_startTime: {
            userId,
            dayOfWeek: dayInt,
            startTime,
          },
        },
        update: {
          title: `Cursado: ${trimmedName}`,
          category: Category.ACADEMIC,
          endTime,
          isFlexible: false,
        },
        create: {
          userId,
          title: `Cursado: ${trimmedName}`,
          category: Category.ACADEMIC,
          dayOfWeek: dayInt,
          startTime,
          endTime,
          isFlexible: false,
        },
      });
    }

    return res.status(201).json({
      success: true,
      subject: {
        id: progress.id,
        name: progress.subject,
        progressPerc: progress.progressPerc,
        exam: createdExam,
        routine: createdRoutine,
      },
    });
  } catch (error: any) {
    console.error('Error creating academic subject:', error);
    return res.status(500).json({ error: error.message || 'Error al crear materia' });
  }
});

// PATCH /api/academic/subject — Edita nombre y/o horarios de cursado de una materia del usuario
router.patch('/academic/subject', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const { originalName, name, schedules } = req.body || {};
    const prevRaw = typeof originalName === 'string' && originalName.trim() ? originalName.trim() : (typeof name === 'string' ? name.trim() : '');
    const nextName = typeof name === 'string' && name.trim() ? name.trim() : prevRaw;

    if (!prevRaw || !nextName) {
      return res.status(400).json({ error: 'El nombre de la materia es obligatorio' });
    }

    const normalizeKey = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const extractSubjectFromTitle = (title: string) =>
      title
        .replace(/^Cursado:\s*/i, '')
        .replace(/^Estudio\s*(Mañana|Tarde|Noche)?:\s*/i, '')
        .trim();

    const dayMap: Record<string, number> = {
      domingo: 0,
      lunes: 1,
      martes: 2,
      miercoles: 3,
      miércoles: 3,
      jueves: 4,
      viernes: 5,
      sabado: 6,
      sábado: 6,
    };

    const prevKey = normalizeKey(prevRaw);
    const nextKey = normalizeKey(nextName);

    await prisma.$transaction(async (tx) => {
      // 1. Renombrar exámenes y slots del usuario si cambió el nombre
      if (prevKey !== nextKey || prevRaw !== nextName) {
        const userExams = await tx.exam.findMany({ where: { userId } });
        const examIdsToRename = userExams
          .filter((e) => normalizeKey(e.subject) === prevKey)
          .map((e) => e.id);
        if (examIdsToRename.length > 0) {
          await tx.exam.updateMany({
            where: { id: { in: examIdsToRename }, userId },
            data: { subject: nextName },
          });
        }

        const userSlots = await tx.plannedSlot.findMany({
          where: { userId, category: Category.ACADEMIC },
        });
        for (const sl of userSlots) {
          if (sl.subject && normalizeKey(sl.subject) === prevKey) {
            await tx.plannedSlot.update({
              where: { id: sl.id },
              data: { subject: nextName },
            });
          }
        }

        // Asegurar AcademicSubject & AcademicProgress con el nuevo nombre preservando syllabus
        const prevSubj = await tx.academicSubject.findFirst({
          where: { name: { equals: prevRaw, mode: 'insensitive' } },
        });
        const existingNextSubj = await tx.academicSubject.findFirst({
          where: { name: { equals: nextName, mode: 'insensitive' } },
        });
        if (!existingNextSubj) {
          await tx.academicSubject.create({
            data: {
              name: nextName,
              progressPerc: prevSubj?.progressPerc ?? 0,
              syllabus: (prevSubj?.syllabus as any) ?? [],
            },
          });
        }
        const prevProg = await tx.academicProgress.findFirst({
          where: { subject: { equals: prevRaw, mode: 'insensitive' } },
        });
        const existingNextProg = await tx.academicProgress.findFirst({
          where: { subject: { equals: nextName, mode: 'insensitive' } },
        });
        if (!existingNextProg) {
          await tx.academicProgress.create({
            data: {
              subject: nextName,
              progressPerc: prevProg?.progressPerc ?? prevSubj?.progressPerc ?? 0,
            },
          });
        }
      }

      // 2. Actualizar horarios de cursado (FixedRoutine) del usuario
      const userAcademicRoutines = await tx.fixedRoutine.findMany({
        where: { userId, category: Category.ACADEMIC },
      });
      const matchingRoutineIds = userAcademicRoutines
        .filter((r) => {
          const rk = normalizeKey(extractSubjectFromTitle(r.title));
          return rk === prevKey || rk === nextKey;
        })
        .map((r) => r.id);

      if (Array.isArray(schedules)) {
        if (matchingRoutineIds.length > 0) {
          await tx.fixedRoutine.deleteMany({
            where: { id: { in: matchingRoutineIds }, userId },
          });
        }

        for (const sch of schedules) {
          if (!sch) continue;
          const dayKey = typeof sch.day === 'string' ? normalizeKey(sch.day) : '';
          const dayOfWeek =
            typeof sch.dayOfWeek === 'number'
              ? sch.dayOfWeek
              : typeof sch.day === 'number'
              ? sch.day
              : (dayMap[dayKey] ?? 1);

          let startTime = typeof sch.startTime === 'string' ? sch.startTime.trim() : '';
          let endTime = typeof sch.endTime === 'string' ? sch.endTime.trim() : '';
          if ((!startTime || !endTime) && typeof sch.time === 'string') {
            const parts = sch.time.split('-').map((p: string) => p.trim());
            startTime = startTime || parts[0] || '08:00';
            endTime = endTime || parts[1] || '12:00';
          }
          startTime = startTime || '08:00';
          endTime = endTime || '12:00';

          await tx.fixedRoutine.upsert({
            where: {
              userId_dayOfWeek_startTime: {
                userId,
                dayOfWeek,
                startTime,
              },
            },
            update: {
              title: `Cursado: ${nextName}`,
              category: Category.ACADEMIC,
              endTime,
              isFlexible: false,
            },
            create: {
              userId,
              title: `Cursado: ${nextName}`,
              category: Category.ACADEMIC,
              dayOfWeek,
              startTime,
              endTime,
              isFlexible: false,
            },
          });
        }
      } else if (prevKey !== nextKey && matchingRoutineIds.length > 0) {
        await tx.fixedRoutine.updateMany({
          where: { id: { in: matchingRoutineIds }, userId },
          data: { title: `Cursado: ${nextName}` },
        });
      }
    });

    return res.status(200).json({ success: true, name: nextName });
  } catch (error: any) {
    console.error('Error updating academic subject:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar la materia' });
  }
});

// DELETE /api/academic/subject — Elimina una materia del usuario junto con sus exámenes y horarios de cursado
router.delete('/academic/subject', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const rawName =
      (typeof req.query.name === 'string' ? req.query.name : '') ||
      (typeof req.body?.name === 'string' ? req.body.name : '');
    const trimmedName = rawName.trim();
    if (!trimmedName) {
      return res.status(400).json({ error: 'El nombre de la materia es requerido' });
    }

    const normalizeKey = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const extractSubjectFromTitle = (title: string) =>
      title
        .replace(/^Cursado:\s*/i, '')
        .replace(/^Estudio\s*(Mañana|Tarde|Noche)?:\s*/i, '')
        .trim();

    const targetKey = normalizeKey(trimmedName);

    const deletedCounts = await prisma.$transaction(async (tx) => {
      const userExams = await tx.exam.findMany({ where: { userId } });
      const examIds = userExams
        .filter((e) => normalizeKey(e.subject) === targetKey)
        .map((e) => e.id);

      let deletedExams = 0;
      if (examIds.length > 0) {
        const resExams = await tx.exam.deleteMany({
          where: { id: { in: examIds }, userId },
        });
        deletedExams = resExams.count;
      }

      const userRoutines = await tx.fixedRoutine.findMany({
        where: { userId, category: Category.ACADEMIC },
      });
      const routineIds = userRoutines
        .filter((r) => normalizeKey(extractSubjectFromTitle(r.title)) === targetKey)
        .map((r) => r.id);

      let deletedRoutines = 0;
      if (routineIds.length > 0) {
        const resRoutines = await tx.fixedRoutine.deleteMany({
          where: { id: { in: routineIds }, userId },
        });
        deletedRoutines = resRoutines.count;
      }

      const userSlots = await tx.plannedSlot.findMany({
        where: { userId, category: Category.ACADEMIC },
      });
      const slotIds = userSlots
        .filter((s) => s.subject && normalizeKey(s.subject) === targetKey)
        .map((s) => s.id);
      if (slotIds.length > 0) {
        await tx.plannedSlot.deleteMany({
          where: { id: { in: slotIds }, userId },
        });
      }

      return { deletedExams, deletedRoutines };
    });

    return res.status(200).json({
      success: true,
      deletedSubject: trimmedName,
      ...deletedCounts,
    });
  } catch (error: any) {
    console.error('Error deleting academic subject:', error);
    return res.status(500).json({ error: error.message || 'Error al eliminar la materia' });
  }
});

router.get('/habits/overview', requireAuth, getHabitsOverview);
router.get('/books/overview', requireAuth, getBooksOverview);
router.post('/books/start-reading', requireAuth, startReadingBook);

router.get('/books', requireAuth, BooksController.getBooks);
router.post('/books', requireAuth, BooksController.createBook);
router.patch('/books/:id', requireAuth, BooksController.updateBook);
router.patch('/books/:id/start', requireAuth, BooksController.startReadingById);
router.delete('/books/:id', requireAuth, BooksController.deleteBook);

// Tasks (Kanban / ProjectTasks)
router.get('/tasks', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const tasks = await prisma.projectTask.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(tasks);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/tasks', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const { title, system, status, priority } = req.body;
    if (!title) return res.status(400).json({ error: 'Título es requerido' });

    const task = await prisma.projectTask.create({
      data: {
        userId,
        title: String(title).trim(),
        system: system ? String(system).trim() : 'General',
        status: status || 'TODO',
        priority: priority || 'IMPORTANT',
      },
    });
    return res.status(201).json(task);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/tasks/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.projectTask.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Tarea no encontrada' });

    const updated = await prisma.projectTask.update({
      where: { id },
      data: req.body,
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/tasks/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.projectTask.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Tarea no encontrada' });

    await prisma.projectTask.delete({ where: { id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Exams
router.get('/exams', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const exams = await prisma.exam.findMany({
      where: { userId },
      orderBy: { date: 'asc' },
    });
    const now = new Date();
    const enriched = exams.map((exam) => ({
      ...exam,
      dateStr: extractCalendarDateStr(exam.date),
      daysRemaining: getArgentinaDiffDays(exam.date, now),
    }));
    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/exams', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const { subject, type, date, weight } = req.body;
    if (!subject || !date) return res.status(400).json({ error: 'Materia y fecha son obligatorias' });

    const trimmedSubject = String(subject).trim();
    const normalizedDate = normalizeCalendarDateForStorage(date);

    // Asegurar AcademicSubject asociado
    await prisma.academicSubject.upsert({
      where: { name: trimmedSubject },
      update: {},
      create: {
        name: trimmedSubject,
        progressPerc: 0,
        syllabus: [],
      },
    });

    const exam = await prisma.exam.create({
      data: {
        userId,
        subject: trimmedSubject,
        type: type ? String(type).trim() : 'Parcial',
        date: normalizedDate,
        weight: typeof weight === 'number' ? weight : parseFloat(weight) || 1.0,
      },
    });
    return res.status(201).json({
      ...exam,
      dateStr: extractCalendarDateStr(exam.date),
      daysRemaining: getArgentinaDiffDays(exam.date),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/exams/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.exam.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Examen no encontrado' });

    const data: any = { ...req.body };
    if (data.subject !== undefined) data.subject = String(data.subject).trim();
    if (data.type !== undefined) data.type = String(data.type).trim();
    if (data.date) data.date = normalizeCalendarDateForStorage(data.date);
    if (data.weight !== undefined) data.weight = Number(data.weight);

    const updated = await prisma.exam.update({
      where: { id },
      data,
    });
    return res.json({
      ...updated,
      dateStr: extractCalendarDateStr(updated.date),
      daysRemaining: getArgentinaDiffDays(updated.date),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/exams/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.exam.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Examen no encontrado' });

    await prisma.exam.delete({ where: { id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Recurring Rules (Fixed Routines)
router.get('/recurring-rules', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const rules = await prisma.fixedRoutine.findMany({
      where: { userId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return res.json(rules);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/recurring-rules', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const { title, category, dayOfWeek, startTime, endTime, isFlexible } = req.body;
    if (!title || startTime === undefined || endTime === undefined) {
      return res.status(400).json({ error: 'Título, hora de inicio y fin son obligatorios' });
    }

    const safeCategory = normalizeCategory(category);

    const rule = await prisma.fixedRoutine.create({
      data: {
        userId,
        title: String(title).trim(),
        category: safeCategory,
        dayOfWeek: Number(dayOfWeek) || 0,
        startTime: String(startTime).trim(),
        endTime: String(endTime).trim(),
        isFlexible: Boolean(isFlexible),
      },
    });
    return res.status(201).json(rule);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/recurring-rules/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.fixedRoutine.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Regla no encontrada' });

    const dataToUpdate: any = { ...req.body };
    if (dataToUpdate.category !== undefined) {
      dataToUpdate.category = normalizeCategory(dataToUpdate.category);
    }
    if (dataToUpdate.dayOfWeek !== undefined) {
      dataToUpdate.dayOfWeek = Number(dataToUpdate.dayOfWeek);
    }
    if (dataToUpdate.isFlexible !== undefined) {
      dataToUpdate.isFlexible = Boolean(dataToUpdate.isFlexible);
    }

    const updated = await prisma.fixedRoutine.update({
      where: { id },
      data: dataToUpdate,
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/recurring-rules/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.fixedRoutine.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Regla no encontrada' });

    await prisma.fixedRoutine.delete({ where: { id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Rutas alias /routines para compatibilidad multi-tenant
router.get('/routines', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const rules = await prisma.fixedRoutine.findMany({
      where: { userId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return res.json(rules);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/routines', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const { title, category, dayOfWeek, startTime, endTime, isFlexible } = req.body;
    if (!title || startTime === undefined || endTime === undefined) {
      return res.status(400).json({ error: 'Título, hora de inicio y fin son obligatorios' });
    }

    const safeCategory = normalizeCategory(category);

    const rule = await prisma.fixedRoutine.create({
      data: {
        userId,
        title: String(title).trim(),
        category: safeCategory,
        dayOfWeek: Number(dayOfWeek) || 0,
        startTime: String(startTime).trim(),
        endTime: String(endTime).trim(),
        isFlexible: Boolean(isFlexible),
      },
    });
    return res.status(201).json(rule);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/routines/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.fixedRoutine.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Rutina no encontrada' });

    const dataToUpdate: any = { ...req.body };
    if (dataToUpdate.category !== undefined) {
      dataToUpdate.category = normalizeCategory(dataToUpdate.category);
    }
    if (dataToUpdate.dayOfWeek !== undefined) {
      dataToUpdate.dayOfWeek = Number(dataToUpdate.dayOfWeek);
    }
    if (dataToUpdate.isFlexible !== undefined) {
      dataToUpdate.isFlexible = Boolean(dataToUpdate.isFlexible);
    }

    const updated = await prisma.fixedRoutine.update({
      where: { id },
      data: dataToUpdate,
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/routines/:id', requireAuth, async (req, res) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const userId = authReq.userId || authReq.user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });
    const id = String(req.params.id);

    const existing = await prisma.fixedRoutine.findFirst({ where: { id, userId } });
    if (!existing) return res.status(404).json({ error: 'Rutina no encontrada' });

    await prisma.fixedRoutine.delete({ where: { id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Rutas de Pagos Manuales y Admin
router.get("/billing/config", getPaymentConfig);
router.post("/billing/submit", requireAuth, submitPaymentReceipt);
router.get("/billing/my-payments", requireAuth, getMyPayments);
router.get("/admin/payments", requireAuth, getAdminPayments);
router.post("/admin/payments/:paymentId/approve", requireAuth, approvePayment);
router.post("/admin/users/:userId/plan-action", requireAuth, toggleUserPlan);

// Rutas de Módulos Personalizados (Custom Modules)
router.get('/custom-modules', requireAuth, CustomModulesController.listModules);
router.post('/custom-modules', requireAuth, CustomModulesController.createModule);
router.get('/custom-modules/:id', requireAuth, CustomModulesController.getModule);
router.patch('/custom-modules/:id', requireAuth, CustomModulesController.updateModule);
router.delete('/custom-modules/:id', requireAuth, CustomModulesController.deleteModule);

router.post('/custom-modules/:id/items', requireAuth, CustomModulesController.addItem);
router.patch('/custom-modules/:id/items/:itemId', requireAuth, CustomModulesController.updateItem);
router.delete('/custom-modules/:id/items/:itemId', requireAuth, CustomModulesController.deleteItem);

// Rutas de Solicitudes de Módulos (Module Requests)
router.post('/module-requests', requireAuth, CustomModulesController.createRequest);
router.get('/module-requests/my', requireAuth, CustomModulesController.getMyRequests);
router.get('/admin/module-requests', requireAuth, CustomModulesController.getAdminRequests);
router.patch('/admin/module-requests/:id', requireAuth, CustomModulesController.updateAdminRequest);

// Rutas de Inteligencia Artificial (Onboarding & BYOK)
router.get('/ai/settings', requireAuth, AiOnboardingController.getSettings);
router.patch('/ai/settings', requireAuth, AiOnboardingController.updateSettings);
router.post('/ai/onboarding-plan', requireAuth, AiOnboardingController.generatePlan);
router.post('/ai/apply-plan', requireAuth, AiOnboardingController.applyPlan);
router.patch('/user/modules', requireAuth, AiOnboardingController.updateModules);

// Rutas de Cartera, Inversiones & Trading (Finance & Portfolio Module)
router.get('/finance/overview', requireAuth, FinanceController.getOverview);
router.get('/finance/assets', requireAuth, FinanceController.listAssets);
router.post('/finance/assets', requireAuth, FinanceController.createAsset);
router.patch('/finance/assets/:id', requireAuth, FinanceController.updateAsset);
router.delete('/finance/assets/:id', requireAuth, FinanceController.deleteAsset);

router.get('/finance/prop-accounts', requireAuth, FinanceController.listPropAccounts);
router.post('/finance/prop-accounts', requireAuth, FinanceController.createPropAccount);
router.patch('/finance/prop-accounts/:id', requireAuth, FinanceController.updatePropAccount);
router.delete('/finance/prop-accounts/:id', requireAuth, FinanceController.deletePropAccount);
router.get('/finance/trading-accounts', requireAuth, FinanceController.listPropAccounts);
router.post('/finance/trading-accounts', requireAuth, FinanceController.createPropAccount);
router.patch('/finance/trading-accounts/:id', requireAuth, FinanceController.updatePropAccount);
router.delete('/finance/trading-accounts/:id', requireAuth, FinanceController.deletePropAccount);

router.get('/finance/trades', requireAuth, FinanceController.listTrades);
router.post('/finance/trades', requireAuth, FinanceController.createTrade);
router.patch('/finance/trades/:id', requireAuth, FinanceController.updateTrade);
router.delete('/finance/trades/:id', requireAuth, FinanceController.deleteTrade);

// Alias /api/portfolio/*
router.get('/portfolio/summary', requireAuth, PortfolioController.getSummary);
router.get('/portfolio/overview', requireAuth, PortfolioController.getOverview);
router.get('/portfolio/assets', requireAuth, PortfolioController.listAssets);
router.post('/portfolio/assets', requireAuth, PortfolioController.createAsset);
router.patch('/portfolio/assets/:id', requireAuth, PortfolioController.updateAsset);
router.delete('/portfolio/assets/:id', requireAuth, PortfolioController.deleteAsset);
router.get('/portfolio/prop-accounts', requireAuth, PortfolioController.listPropAccounts);
router.post('/portfolio/prop-accounts', requireAuth, PortfolioController.createPropAccount);
router.patch('/portfolio/prop-accounts/:id', requireAuth, PortfolioController.updatePropAccount);
router.delete('/portfolio/prop-accounts/:id', requireAuth, PortfolioController.deletePropAccount);
router.get('/portfolio/trading-accounts', requireAuth, PortfolioController.listPropAccounts);
router.post('/portfolio/trading-accounts', requireAuth, PortfolioController.createPropAccount);
router.patch('/portfolio/trading-accounts/:id', requireAuth, PortfolioController.updatePropAccount);
router.delete('/portfolio/trading-accounts/:id', requireAuth, PortfolioController.deletePropAccount);
router.get('/portfolio/trades', requireAuth, PortfolioController.listTrades);
router.post('/portfolio/trades', requireAuth, PortfolioController.createTrade);
router.patch('/portfolio/trades/:id', requireAuth, PortfolioController.updateTrade);
router.delete('/portfolio/trades/:id', requireAuth, PortfolioController.deleteTrade);

export default router;

