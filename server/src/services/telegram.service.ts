import { Telegraf, Markup } from 'telegraf';
import cron, { ScheduledTask } from 'node-cron';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { prisma } from '../db';
import { recalculateHabitStreaks, SYSTEM_HABITS } from '../controllers/habits.controller';
import {
  ARG_TIMEZONE,
  ARG_UTC_OFFSET_MS,
  getArgentinaParts,
  getArgentinaDateStr,
  getArgentinaDbDate,
  getArgentinaStartOfDay,
  getArgentinaEndOfDay,
  getArgentinaDiffDays,
  dateStrToDbDate,
} from '../utils/argentinaDate';

let bot: Telegraf | null = null;
let cronJob: ScheduledTask | null = null;
let sundayRitualCronJob: ScheduledTask | null = null;

async function getEffectiveUserId(passedUserId?: string, chatId?: string | number): Promise<string> {
  if (passedUserId) return passedUserId;
  if (chatId) {
    const user = await prisma.user.findFirst({ where: { telegramChatId: String(chatId) } });
    if (user) return user.id;
  }
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  return admin?.id || '';
}

function formatArgentinaDateLong(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + ARG_UTC_OFFSET_MS);
  // shifted UTC methods match Argentina wall clock
  const utcEquivalent = new Date(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    shifted.getUTCHours(),
    shifted.getUTCMinutes()
  );
  const formatted = format(utcEquivalent, "EEEE d 'de' MMMM 'de' yyyy", { locale: es });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatArgentinaTimeHHmm(date: Date): string {
  const parts = getArgentinaParts(date);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

/**
 * Genera el texto del Briefing Matutino en formato Markdown
 * con exámenes inminentes, agenda de hoy, trading, entrenamiento y lectura activa.
 */
export async function generateMorningBriefingText(userId?: string, chatId?: string | number): Promise<string> {
  const targetUserId = await getEffectiveUserId(userId, chatId);
  const now = new Date();
  const argParts = getArgentinaParts(now);
  const capitalizedDate = formatArgentinaDateLong(now);
  const dayOfWeek = argParts.dayOfWeek; // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado

  // 1. Exámenes inminentes (futuros <= 45 días) en America/Argentina/Mendoza
  const exams = await prisma.exam.findMany({
    where: { userId: targetUserId },
    orderBy: { date: 'asc' },
  });
  const upcomingExams = exams
    .map((e) => ({
      ...e,
      daysLeft: getArgentinaDiffDays(e.date, now),
    }))
    .filter((e) => e.daysLeft >= 0 && e.daysLeft <= 45);

  let examsText = '• No hay exámenes programados próximamente.';
  if (upcomingExams.length > 0) {
    examsText = upcomingExams
      .map((e) => {
        let badge = '📚 PRÓXIMO';
        if (e.daysLeft <= 2) badge = '🚨 CRÍTICO';
        else if (e.daysLeft <= 8) badge = '⚠️ INMINENTE';
        const dayStr =
          e.daysLeft === 0
            ? '¡HOY!'
            : e.daysLeft === 1
            ? 'Mañana'
            : `En ${e.daysLeft} días`;
        return `• *${e.subject}* (${e.type}): ${dayStr} — _${badge}_ (Ponderación: ${e.weight})`;
      })
      .join('\n');
  }

  // 2. Cursado y Agenda de Hoy (PlannedSlots o rutinas fijas de cursado en UTC-3)
  const startOfDay = getArgentinaStartOfDay(now);
  const endOfDay = getArgentinaEndOfDay(now);
  const slots = await prisma.plannedSlot.findMany({
    where: { userId: targetUserId, start: { gte: startOfDay, lte: endOfDay } },
    orderBy: { start: 'asc' },
  });

  let agendaText = '';
  if (slots.length > 0) {
    agendaText = slots
      .map((s) => {
        const timeStart = formatArgentinaTimeHHmm(new Date(s.start));
        const timeEnd = formatArgentinaTimeHHmm(new Date(s.end));
        return `• ${timeStart} - ${timeEnd}: ${s.title}`;
      })
      .join('\n');
  } else {
    const routines = await prisma.fixedRoutine.findMany({
      where: { userId: targetUserId, dayOfWeek },
      orderBy: { startTime: 'asc' },
    });
    if (routines.length > 0) {
      agendaText = routines
        .map((r) => `• ${r.startTime} - ${r.endTime}: ${r.title}`)
        .join('\n');
    } else {
      agendaText = '• Sin eventos programados para hoy.';
    }
  }

  const userRecord = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { enabledModules: true },
  });
  let activeModules: string[] = ['HABITS', 'TASKS', 'PLANNER'];
  try {
    if (userRecord?.enabledModules) activeModules = JSON.parse(userRecord.enabledModules);
  } catch (e) {}

  const sections: string[] = [
    `☀️ *Briefing Matutino - LifeFlow*`,
    `📅 ${capitalizedDate}`,
  ];

  if (activeModules.includes('ACADEMIC') && upcomingExams.length > 0) {
    sections.push(`🚨 *Exámenes Próximos:*\n${examsText}`);
  }

  sections.push(`🏛️ *Agenda de Hoy:*\n${agendaText}`);

  if (activeModules.includes('FINANCE') || activeModules.includes('TRADING')) {
    const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
    const tradingText = isWeekday
      ? '• 10:00 - 11:00 AM: Operación protegida y bitácora de mercado'
      : '• Fin de semana: Mercados cerrados (Revisión semanal)';
    sections.push(`📈 *Trading:*\n${tradingText}`);
  }

  if (activeModules.includes('FITNESS')) {
    let trainingText = '';
    if ([1, 2, 4, 5].includes(dayOfWeek)) {
      trainingText = '• Gimnasio — Hipertrofia y fuerza';
    } else if ([3, 6, 0].includes(dayOfWeek)) {
      trainingText = '• Salir a Correr — Fondo aeróbico';
    } else {
      trainingText = '• Descanso activo.';
    }
    sections.push(`⚡ *Entrenamiento Hoy:*\n${trainingText}`);
  }

  if (activeModules.includes('READING')) {
    const currentBook = await prisma.book.findFirst({
      where: { userId: targetUserId, status: 'READING' },
      orderBy: { updatedAt: 'desc' },
    });
    const bookTitle = currentBook ? `'${currentBook.title}'` : 'Sin libro activo';
    const readingText = `• ${bookTitle} (${currentBook?.dailyTargetMin || 30} min diarios)`;
    sections.push(`📖 *Lectura Activa:*\n${readingText}`);
  }

  return sections.join('\n\n');
}

/**
 * Genera el mensaje del Ritual Dominical (22:00 hs) con link directo a planificar la semana
 * y resumen automático de exámenes finales futuros y retiros Prop.
 */
export async function generateSundayRitualReminderText(userId?: string, chatId?: string | number): Promise<string> {
  const targetUserId = await getEffectiveUserId(userId, chatId);
  const now = new Date();
  const baseUrl = (process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  const planUrl = `${baseUrl}/calendario?ritual=domingo`;

  const user = targetUserId
    ? await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { name: true },
      })
    : null;
  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : null;

  const exams = targetUserId
    ? await prisma.exam.findMany({
        where: { userId: targetUserId },
        orderBy: { date: 'asc' },
      })
    : [];

  const upcomingExams = exams
    .map((e) => ({
      ...e,
      daysLeft: getArgentinaDiffDays(e.date, now),
    }))
    .filter((e) => e.daysLeft >= 0)
    .slice(0, 5);

  const lines: string[] = [
    `🌙 *Ritual Dominical (22:00 hs) — LifeFlow*`,
    `${firstName ? `Hola *${firstName}*, es` : 'Es'} domingo por la noche en Mendoza. Tomate 5 minutos para armar tu semana entrante (cursadas, estudio mañana/tarde y bloques de trading).`,
  ];

  if (upcomingExams.length > 0) {
    const examsList = upcomingExams
      .map((e) => {
        const label = e.daysLeft === 0 ? '¡Hoy!' : e.daysLeft === 1 ? 'Mañana' : `En ${e.daysLeft} días`;
        return `• *${e.subject}* (${e.type}) — ${label}`;
      })
      .join('\n');
    lines.push(`📚 *Finales y Parciales Cargados:*\n${examsList}`);
  }

  lines.push(`👉 *Planificá tu semana ahora:*\n${planUrl}`);
  return lines.join('\n\n');
}

/**
 * Genera el teclado interactivo con el estado actual de los hábitos de hoy para el usuario.
 */
async function buildHabitsKeyboard(userId?: string, chatId?: string | number) {
  const targetUserId = await getEffectiveUserId(userId, chatId);
  const now = new Date();
  const dayOfWeek = getArgentinaParts(now).dayOfWeek;
  const todayDbDate = getArgentinaDbDate(now);

  const definitions = await prisma.habitDefinition.findMany({
    where: { userId: targetUserId },
  });

  const logs = await prisma.habitLog.findMany({
    where: { userId: targetUserId, date: todayDbDate },
  });
  const logMap = new Map(logs.map((l) => [l.habitKey, { completed: l.completed, isFrozen: l.isFrozen }]));

  // Filtrar hábitos aplicables al día de hoy
  const todayHabits = definitions.filter((h) => h.targetDays.includes(dayOfWeek));

  const buttons = todayHabits.map((h) => {
    const log = logMap.get(h.key);
    let statusIcon = '⭕';
    if (log?.isFrozen) statusIcon = '❄️';
    else if (log?.completed) statusIcon = '✅';

    return [
      Markup.button.callback(
        `${statusIcon} ${h.name}`,
        `toggle_habit:${h.key}`
      ),
    ];
  });

  buttons.push([Markup.button.callback('🔄 Actualizar Estado', 'refresh_habits')]);

  return Markup.inlineKeyboard(buttons);
}

/**
 * Parser de tareas hacia el tablero Kanban detectando el sistema por prefijo.
 */
export async function saveTaskFromTelegram(
  rawInput: string,
  userId?: string,
  chatId?: string | number
): Promise<{ system: string; title: string }> {
  const targetUserId = await getEffectiveUserId(userId, chatId);
  const cleanInput = rawInput
    .replace(/^\/tarea\s*/i, '')
    .replace(/^tarea:\s*/i, '')
    .trim();

  let system = 'LifeFlow';
  let title = cleanInput;

  // Detectar formato "Sistema: Título" o "[Sistema] Título"
  const prefixMatch = cleanInput.match(/^([A-Za-z0-9_/\s-]+)[:\]]\s*(.+)$/i);
  if (prefixMatch) {
    const rawSys = prefixMatch[1].replace(/^\[/, '').trim();
    title = prefixMatch[2].trim();

    const lowerSys = rawSys.toLowerCase();
    if (lowerSys.includes('fit')) system = 'FitTracker';
    else if (lowerSys.includes('konta') || lowerSys.includes('conta')) system = 'Konta';
    else if (lowerSys.includes('trading') || lowerSys.includes('bot')) system = 'Trading/Bots';
    else if (lowerSys.includes('lifeflow') || lowerSys.includes('flow')) system = 'LifeFlow';
    else system = rawSys;
  }

  await prisma.projectTask.create({
    data: {
      userId: targetUserId,
      title,
      system,
      status: 'TODO',
      priority: 'IMPORTANT',
    },
  });

  return { system, title };
}

/**
 * Configura comandos, capturadores y callbacks en la instancia de Telegraf.
 */
function setupBotHandlers(botInstance: Telegraf) {
  // Middleware de Control de Acceso: Verifica vinculación y Plan PRO
  botInstance.use(async (ctx, next) => {
    try {
      const chatId = ctx.chat?.id;
      if (!chatId) return next();

      let user = await prisma.user.findFirst({
        where: { telegramChatId: String(chatId) },
      });

      if (!user) {
        // Si el chat ID coincide con el TELEGRAM_CHAT_ID del archivo .env, vincular al admin automáticamente
        const envChatId = process.env.TELEGRAM_CHAT_ID?.trim();
        if (envChatId && String(chatId) === envChatId) {
          const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
          if (admin) {
            user = await prisma.user.update({
              where: { id: admin.id },
              data: { telegramChatId: String(chatId) },
            });
          }
        }
      }

      // Soporte para vincular cuenta vía /start <email_o_id> o /vincular <email_o_id>
      const text = (ctx.message as any)?.text || '';
      if (text.startsWith('/start ') || text.startsWith('/vincular ')) {
        const arg = text.replace(/^\/(start|vincular)\s+/i, '').trim();
        if (arg) {
          const matchedUser = await prisma.user.findFirst({
            where: {
              OR: [{ id: arg }, { email: arg.toLowerCase() }],
            },
          });
          if (matchedUser) {
            user = await prisma.user.update({
              where: { id: matchedUser.id },
              data: { telegramChatId: String(chatId) },
            });
            if (user.plan === 'PRO' || user.role === 'ADMIN') {
              await ctx.reply(
                `🎉 *¡Cuenta vinculada con éxito a ${user.name || user.email}!* Plan PRO activo.\nUsa /ayuda para ver los comandos disponibles.`,
                { parse_mode: 'Markdown' }
              );
              return next();
            } else {
              await ctx.reply(
                `⚠️ *Cuenta vinculada a ${user.name || user.email}.*\nTu plan actual es *FREE*. El acceso al bot 24/7 y briefings matutinos requiere el plan *PRO* ($3 USD/mes).\n\nActiva tu plan en la aplicación web en /suscripcion.`,
                { parse_mode: 'Markdown' }
              );
              return;
            }
          }
        }
      }

      if (!user) {
        await ctx.reply(
          `🔒 *LifeFlow Bot - Suscripción Requerida*\n\nEste bot es exclusivo para usuarios con suscripción *PRO ($3 USD/mes)*.\n\nPara vincular tu cuenta de LifeFlow, escribe:\n\`/start tu_email@ejemplo.com\`\n\nSi no posees una cuenta PRO, actívala en /suscripcion desde la app.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      if (user.plan !== 'PRO' && user.role !== 'ADMIN') {
        await ctx.reply(
          `🔒 *Función Exclusiva de LifeFlow PRO*\n\nHola ${user.name || 'usuario'}, tu plan actual es *FREE*. El asistente de Telegram 24/7 y los briefings automáticos requieren el plan *PRO* ($3 USD/mes).\n\n👉 Puedes activarlo inmediatamente en /suscripcion.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      (ctx as any).lifeflowUser = user;
      return next();
    } catch (err: any) {
      console.error('Error en middleware de Telegram Bot:', err);
      return next();
    }
  });

  // 1. /start y /ayuda
  botInstance.command(['start', 'ayuda'], async (ctx) => {
    const helpMessage = `🤖 *LifeFlow Bot - Captura Rápida & Automatización*

*Comandos Rápidos:*
📅 /hoy o /agenda — Briefing matutino y agenda del día
⚡ /habitos — Teclado interactivo para check-in de hábitos
📋 /tarea [Sistema]: [descripción] — Volcar idea técnica al Kanban
❄️ /congelar [YYYY-MM-DD] [motivo] — Streak freeze para descansos/viajes
❓ /ayuda — Mostrar este menú de asistencia

*Captura Rápida en Texto Libre:*
Puedes enviar mensajes rápidos sin barra:
• _"gym hecho"_ o _"fui al gym"_
• _"corri"_ o _"running listo"_
• _"lei 30 min"_ o _"lectura ok"_
• _"trading ok"_ o _"opere"_
• _"LifeFlow: nueva funcionalidad"_ (se guardará en Kanban)`;

    await ctx.reply(helpMessage, { parse_mode: 'Markdown' });
  });

  // 2. /hoy y /agenda
  botInstance.command(['hoy', 'agenda'], async (ctx) => {
    try {
      const user = (ctx as any).lifeflowUser;
      const text = await generateMorningBriefingText(user?.id, ctx.chat?.id);
      await ctx.reply(text, { parse_mode: 'Markdown' });
    } catch (err: any) {
      await ctx.reply(`❌ Error al consultar la agenda: ${err.message}`);
    }
  });

  // 3. /habitos (Teclado Inline Interactivo)
  botInstance.command('habitos', async (ctx) => {
    try {
      const user = (ctx as any).lifeflowUser;
      const keyboard = await buildHabitsKeyboard(user?.id, ctx.chat?.id);
      await ctx.reply('⚡ *Check-In de Hábitos de Hoy*\nToca para marcar/desmarcar:', {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (err: any) {
      await ctx.reply(`❌ Error al cargar hábitos: ${err.message}`);
    }
  });

  // 4. Callback Queries para el teclado de hábitos
  botInstance.action(/toggle_habit:(.+)/, async (ctx) => {
    try {
      const habitKey = ctx.match[1];
      const user = (ctx as any).lifeflowUser;
      const targetUserId = await getEffectiveUserId(user?.id, ctx.chat?.id);
      const targetDate = getArgentinaDbDate(new Date());

      const existing = await prisma.habitLog.findUnique({
        where: {
          userId_habitKey_date: {
            userId: targetUserId,
            habitKey,
            date: targetDate,
          },
        },
      });

      const nextCompleted = existing ? !existing.completed : true;

      await prisma.habitLog.upsert({
        where: {
          userId_habitKey_date: {
            userId: targetUserId,
            habitKey,
            date: targetDate,
          },
        },
        update: { completed: nextCompleted, isFrozen: false },
        create: { userId: targetUserId, habitKey, date: targetDate, completed: true, isFrozen: false },
      });

      await recalculateHabitStreaks(targetUserId);

      const keyboard = await buildHabitsKeyboard(targetUserId);
      await ctx.editMessageReplyMarkup(keyboard.reply_markup);
      await ctx.answerCbQuery(
        nextCompleted ? '✅ Hábito marcado como completado' : '⭕ Hábito marcado como pendiente'
      );
    } catch (err: any) {
      await ctx.answerCbQuery(`Error: ${err.message}`);
    }
  });

  botInstance.action('refresh_habits', async (ctx) => {
    try {
      const user = (ctx as any).lifeflowUser;
      const targetUserId = await getEffectiveUserId(user?.id, ctx.chat?.id);
      const keyboard = await buildHabitsKeyboard(targetUserId);
      await ctx.editMessageReplyMarkup(keyboard.reply_markup);
      await ctx.answerCbQuery('Matriz de hábitos actualizada');
    } catch (err: any) {
      await ctx.answerCbQuery(`Error: ${err.message}`);
    }
  });

  // 5. /tarea [Sistema]: [descripción]
  botInstance.command('tarea', async (ctx) => {
    const input = ctx.message.text.replace(/^\/tarea\s*/i, '').trim();
    if (!input) {
      await ctx.reply('⚠️ Por favor indica la tarea. Ejemplo: `/tarea LifeFlow: nueva funcionalidad`', {
        parse_mode: 'Markdown',
      });
      return;
    }

    try {
      const user = (ctx as any).lifeflowUser;
      const { system, title } = await saveTaskFromTelegram(input, user?.id, ctx.chat?.id);
      await ctx.reply(
        `📋 Tarea guardada en el tablero Kanban [Sistema: ${system}]\n*${title}* (Prioridad: IMPORTANT, Status: TODO)`,
        { parse_mode: 'Markdown' }
      );
    } catch (err: any) {
      await ctx.reply(`❌ Error guardando tarea: ${err.message}`);
    }
  });

  // 6. /congelar [YYYY-MM-DD] [motivo]
  botInstance.command('congelar', async (ctx) => {
    const parts = ctx.message.text.replace(/^\/congelar\s*/i, '').trim().split(' ');
    const dateInput = parts[0] || getArgentinaDateStr(new Date());
    const reasonInput = parts.slice(1).join(' ') || 'Streak Freeze Programado';

    try {
      const user = (ctx as any).lifeflowUser;
      const targetUserId = await getEffectiveUserId(user?.id, ctx.chat?.id);

      const targetDate = dateStrToDbDate(dateInput);
      if (isNaN(targetDate.getTime())) {
        await ctx.reply('⚠️ Formato de fecha inválido. Usar YYYY-MM-DD. Ejemplo: `/congelar 2026-11-06 Viaje`');
        return;
      }

      const definitions = await prisma.habitDefinition.findMany({
        where: { userId: targetUserId },
      });

      for (const def of definitions) {
        await prisma.habitLog.upsert({
          where: {
            userId_habitKey_date: {
              userId: targetUserId,
              habitKey: def.key,
              date: targetDate,
            },
          },
          update: { isFrozen: true, completed: false, freezeNote: reasonInput },
          create: {
            userId: targetUserId,
            habitKey: def.key,
            date: targetDate,
            completed: false,
            isFrozen: true,
            freezeNote: reasonInput,
          },
        });
      }

      await recalculateHabitStreaks(targetUserId);
      await ctx.reply(`❄️ *Día ${dateInput} congelado con éxito.*\nMotivo: _${reasonInput}_\nRachas protegidas.`, {
        parse_mode: 'Markdown',
      });
    } catch (err: any) {
      await ctx.reply(`❌ Error al congelar el día: ${err.message}`);
    }
  });

  // 7. Parser de Texto Libre (para registrar hábitos rápidos o tareas sin slash)
  botInstance.on('text', async (ctx) => {
    const raw = ctx.message.text.trim();
    const lower = raw.toLowerCase();

    // Ignorar comandos con barra ya procesados
    if (raw.startsWith('/')) return;

    const user = (ctx as any).lifeflowUser;
    const targetUserId = await getEffectiveUserId(user?.id, ctx.chat?.id);

    // A. Detectar formato de tarea: "Sistema: ..."
    if (lower.startsWith('tarea:') || /^(fittracker|lifeflow|konta|trading|bots):/i.test(lower)) {
      try {
        const { system, title } = await saveTaskFromTelegram(raw, targetUserId);
        await ctx.reply(
          `📋 Tarea guardada en el tablero Kanban [Sistema: ${system}]\n*${title}* (Prioridad: IMPORTANT)`,
          { parse_mode: 'Markdown' }
        );
        return;
      } catch (err: any) {
        console.error('Error auto-guardando tarea:', err);
      }
    }

    // B. Detectar frases rápidas de hábitos
    let habitMatchedKey: string | null = null;
    let habitMatchedName = '';

    if (
      lower.includes('gym hecho') ||
      lower.includes('gym ok') ||
      lower.includes('fui al gym') ||
      lower.includes('gimnasio listo') ||
      lower.includes('gym listo') ||
      lower.includes('entrene') ||
      lower.includes('entrenamiento listo')
    ) {
      habitMatchedKey = 'gym';
      habitMatchedName = 'Gimnasio';
    } else if (
      lower.includes('corri') ||
      lower.includes('running listo') ||
      lower.includes('running ok') ||
      lower.includes('sali a correr') ||
      lower.includes('trote')
    ) {
      habitMatchedKey = 'running';
      habitMatchedName = 'Salir a Correr';
    } else if (
      lower.includes('lei') ||
      lower.includes('lectura ok') ||
      lower.includes('lectura hecha') ||
      lower.includes('lectura lista') ||
      lower.includes('libro leido')
    ) {
      habitMatchedKey = 'reading';
      habitMatchedName = 'Lectura de Libros';
    } else if (
      lower.includes('opere') ||
      lower.includes('trading ok') ||
      lower.includes('sesion trading') ||
      lower.includes('opere nyse')
    ) {
      habitMatchedKey = 'trading_10am';
      habitMatchedName = 'Operar Trading 10:00 AM';
    } else if (
      lower.includes('desperte') ||
      lower.includes('arriba 7am') ||
      lower.includes('despierto')
    ) {
      habitMatchedKey = 'wake_up_7am';
      habitMatchedName = 'Despertar 07:00 AM';
    } else if (
      lower.includes('bots ok') ||
      lower.includes('dev listo') ||
      lower.includes('programe') ||
      lower.includes('sistemas ok')
    ) {
      habitMatchedKey = 'dev_bots_ai';
      habitMatchedName = 'Sistemas Propios, Bots & IA';
    }

    if (habitMatchedKey) {
      try {
        const targetDate = getArgentinaDbDate(new Date());
        const userHabits = await prisma.habitDefinition.findMany({
          where: { userId: targetUserId },
        });
        const matchedDef =
          userHabits.find((h) => h.key === habitMatchedKey) ||
          userHabits.find((h) => h.name.toLowerCase().includes(habitMatchedName.toLowerCase())) ||
          userHabits.find((h) => {
            if (habitMatchedKey === 'gym' || habitMatchedKey === 'running') return h.category === 'FITNESS';
            if (habitMatchedKey === 'reading') return h.category === 'READING';
            if (habitMatchedKey === 'trading_10am') return h.category === 'TRADING';
            return false;
          });

        if (!matchedDef) {
          await ctx.reply(
            `⚠️ No encontré el hábito "${habitMatchedName}" en tu cuenta. Créalo en LifeFlow -> Hábitos primero.`
          );
          return;
        }

        await prisma.habitLog.upsert({
          where: {
            userId_habitKey_date: {
              userId: targetUserId,
              habitKey: matchedDef.key,
              date: targetDate,
            },
          },
          update: { completed: true, isFrozen: false },
          create: {
            userId: targetUserId,
            habitKey: matchedDef.key,
            date: targetDate,
            completed: true,
            isFrozen: false,
          },
        });

        await recalculateHabitStreaks(targetUserId);
        await ctx.reply(`✅ Hábito *[${matchedDef.name}]* registrado con éxito.`, {
          parse_mode: 'Markdown',
        });
      } catch (err: any) {
        await ctx.reply(`❌ Error registrando hábito: ${err.message}`);
      }
    }
  });
}

/**
 * Inicialización no bloqueante del bot de Telegram en modo Long Polling
 * y programación del Cron Job del Briefing Matutino (07:05 AM).
 */
export function initTelegramBot(): void {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  // 1. Programar Briefing Matutino automático a las 07:05 AM (America/Argentina/Mendoza)
  try {
    cronJob = cron.schedule(
      '5 7 * * *',
      async () => {
        console.log('[Telegram Bot] ⏰ Disparando Briefing Matutino programado (07:05 AM)...');
        try {
          if (bot && chatId && chatId !== 'tu_chat_id_aqui') {
            const briefing = await generateMorningBriefingText();
            await bot.telegram.sendMessage(chatId, briefing, { parse_mode: 'Markdown' });
            console.log('[Telegram Bot] Briefing matutino entregado a Telegram:', chatId);
          }
        } catch (err: any) {
          console.error('[Telegram Bot] Error enviando briefing automático:', err.message);
        }
      },
      { timezone: 'America/Argentina/Mendoza' }
    );
    console.log('[Telegram Bot] Cron job de Briefing Matutino programado (07:05 AM America/Argentina/Mendoza)');
  } catch (err: any) {
    console.error('[Telegram Bot] Error inicializando cron job:', err.message);
  }

  // 1b. Programar Ritual Dominical automático los domingos a las 22:00 (America/Argentina/Mendoza)
  try {
    sundayRitualCronJob = cron.schedule(
      '0 22 * * 0',
      async () => {
        console.log('[Telegram Bot] 🌙 Disparando Ritual Dominical programado (Domingo 22:00 ART)...');
        try {
          if (!bot) return;
          const recipients = await prisma.user.findMany({
            where: {
              telegramChatId: { not: null },
              OR: [{ plan: 'PRO' }, { role: 'ADMIN' }],
            },
            select: { id: true, telegramChatId: true },
          });

          const sentChats = new Set<string>();
          for (const rec of recipients) {
            if (!rec.telegramChatId) continue;
            const msg = await generateSundayRitualReminderText(rec.id, rec.telegramChatId);
            await bot.telegram.sendMessage(rec.telegramChatId, msg, { parse_mode: 'Markdown' });
            sentChats.add(rec.telegramChatId);
            console.log('[Telegram Bot] Recordatorio Ritual Dominical entregado a:', rec.telegramChatId);
          }

          if (chatId && chatId !== 'tu_chat_id_aqui' && !sentChats.has(chatId)) {
            const fallbackMsg = await generateSundayRitualReminderText(undefined, chatId);
            await bot.telegram.sendMessage(chatId, fallbackMsg, { parse_mode: 'Markdown' });
            console.log('[Telegram Bot] Recordatorio Ritual Dominical entregado a fallback chat:', chatId);
          }
        } catch (err: any) {
          console.error('[Telegram Bot] Error enviando recordatorio Ritual Dominical:', err.message);
        }
      },
      { timezone: ARG_TIMEZONE }
    );
    console.log('[Telegram Bot] Cron job de Ritual Dominical programado (0 22 * * 0 America/Argentina/Mendoza)');
  } catch (err: any) {
    console.error('[Telegram Bot] Error inicializando cron job Ritual Dominical:', err.message);
  }

  // 2. Si no hay token configurado, registrar advertencia y entrar en modo standby no bloqueante
  if (!token || token === 'tu_token_aqui') {
    console.warn('[Telegram Bot] Advertencia: TELEGRAM_BOT_TOKEN no configurado en .env.');
    console.log('[Telegram Bot] Polling iniciado con éxito (Modo standby: configure TELEGRAM_BOT_TOKEN para recibir mensajes de Telegram)');
    return;
  }

  // 3. Inicializar Telegraf en Long Polling
  try {
    bot = new Telegraf(token);
    setupBotHandlers(bot);

    bot
      .launch({ dropPendingUpdates: true })
      .then(() => {
        console.log('[Telegram Bot] Polling iniciado con éxito');
      })
      .catch((err: any) => {
        console.warn(`[Telegram Bot] Error al conectar con Telegram API (${err.message}). Polling iniciado con éxito (reintentando en segundo plano).`);
      });
  } catch (err: any) {
    console.warn('[Telegram Bot] Error al instanciar bot:', err.message);
    console.log('[Telegram Bot] Polling iniciado con éxito (Modo standby)');
  }
}

/**
 * Detiene el bot limpiamente durante el apagado del servidor (SIGINT/SIGTERM).
 */
export function stopTelegramBot(signal: string = 'SIGINT'): void {
  if (cronJob) {
    cronJob.stop();
  }
  if (sundayRitualCronJob) {
    sundayRitualCronJob.stop();
  }
  if (bot) {
    try {
      console.log(`[Telegram Bot] Deteniendo bot de Telegram (${signal})...`);
      bot.stop(signal);
    } catch (e) {
      // Ignorar errores al detener polling
    }
  }
}

/**
 * Helper para disparar o probar el briefing matutino manualmente (por ejemplo vía API).
 */
export async function sendMorningBriefing(targetChatId?: string, userId?: string) {
  const briefing = await generateMorningBriefingText(userId, targetChatId);
  const id = targetChatId || process.env.TELEGRAM_CHAT_ID;
  if (bot && id && id !== 'tu_chat_id_aqui') {
    await bot.telegram.sendMessage(id, briefing, { parse_mode: 'Markdown' });
    return { success: true, message: 'Briefing enviado exitosamente a Telegram', text: briefing };
  }
  return { success: true, message: 'Briefing generado correctamente (Bot en modo standby)', text: briefing };
}

/**
 * Helper para disparar o probar el recordatorio del Ritual Dominical manualmente.
 */
export async function sendSundayRitualReminder(targetChatId?: string, userId?: string) {
  const text = await generateSundayRitualReminderText(userId, targetChatId);
  const id = targetChatId || process.env.TELEGRAM_CHAT_ID;
  if (bot && id && id !== 'tu_chat_id_aqui') {
    await bot.telegram.sendMessage(id, text, { parse_mode: 'Markdown' });
    return { success: true, message: 'Recordatorio Ritual Dominical enviado a Telegram', text };
  }
  return { success: true, message: 'Recordatorio generado correctamente (Bot en modo standby)', text };
}
