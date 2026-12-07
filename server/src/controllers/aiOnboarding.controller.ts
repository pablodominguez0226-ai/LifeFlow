import { Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import { prisma } from '../db';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import { Category } from '@prisma/client';

export interface OnboardingPlanResponse {
  mode: 'CUSTOM_KEY' | 'FREE_TIER';
  enabledModules: string[];
  welcomeSummary: string;
  welcomeTip: string;
  suggestedHabits: Array<{
    name: string;
    frequency: 'DAILY' | 'WEEKDAYS';
    category: string;
    reason?: string;
  }>;
  suggestedTasks: Array<{
    title: string;
    system: string;
    priority: 'URGENT_IMPORTANT' | 'IMPORTANT';
  }>;
  suggestedWeeklyBlocks: Array<{
    title: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    category: string;
  }>;
  tips: string[];
  productivityTips: string[];
}

export function mapToCategoryEnum(raw?: string): Category {
  if (!raw) return Category.PERSONAL;
  const upper = raw.toUpperCase().trim();
  if (upper.includes('STUDY') || upper.includes('ESTUD') || upper.includes('ACADEM') || upper.includes('CURS')) return Category.ACADEMIC;
  if (upper.includes('GYM') || upper.includes('ENTREN') || upper.includes('DEPOR') || upper.includes('FIT') || upper.includes('CORR')) return Category.FITNESS;
  if (upper.includes('READ') || upper.includes('LECT') || upper.includes('LIBRO')) return Category.READING;
  if (upper.includes('TRAD') || upper.includes('INVER') || upper.includes('MERCAD') || upper.includes('NYSE')) return Category.TRADING;
  if (upper.includes('FINAN') || upper.includes('PROYECT')) return Category.PROJECTS;
  if (upper.includes('REST') || upper.includes('SUEÑO') || upper.includes('DESCAN') || upper.includes('DORM')) return Category.REST;
  if (upper.includes('WORK') || upper.includes('TRABAJ') || upper.includes('LABOR') || upper.includes('OFICIN')) return Category.WORK;
  if (upper.includes('HOBB') || upper.includes('PASATIEM') || upper.includes('ARTE') || upper.includes('MUSICA')) return Category.HOBBIES;
  return Category.PERSONAL;
}

export function getDeterministicPlan(
  workTypes: string[],
  workDetail: string,
  hobbyTags: string[],
  hobbyDetail: string,
  mainGoal: string,
  enabledModules: string[],
  isExtended: boolean
): OnboardingPlanResponse {
  const primaryWork = workTypes[0] || (workDetail ? 'Profesional' : 'General');
  const primaryHobby = hobbyTags[0] || (hobbyDetail ? 'Pasatiempos' : 'Personal');

  const habits: OnboardingPlanResponse['suggestedHabits'] = [];
  const tasks: OnboardingPlanResponse['suggestedTasks'] = [];
  const weeklyBlocks: OnboardingPlanResponse['suggestedWeeklyBlocks'] = [];
  const tips: string[] = [];

  // 1. Hábitos y bloques según Trabajo
  if (enabledModules.includes('WORK')) {
    const workLower = (workTypes.join(' ') + ' ' + workDetail).toLowerCase();
    if (workLower.includes('program') || workLower.includes('tech') || workLower.includes('dev')) {
      habits.push(
        { name: 'Bloque Deep Work de programación (90m)', frequency: 'WEEKDAYS', category: 'Trabajo', reason: 'Foco técnico continuo sin distracciones ni notificaciones.' },
        { name: 'Commit y documentación limpia al cerrar jornada', frequency: 'WEEKDAYS', category: 'Trabajo', reason: 'Evita deuda técnica y mantiene claridad mental.' }
      );
      tasks.push(
        { title: 'Definir backlog prioritario y objetivos del sprint actual', system: 'Trabajo', priority: 'URGENT_IMPORTANT' },
        { title: 'Refactorizar o limpiar módulo con mayor deuda técnica', system: 'Trabajo', priority: 'IMPORTANT' }
      );
      weeklyBlocks.push(
        { title: 'Deep Work: Desarrollo & Código', dayOfWeek: 1, startTime: '09:30', endTime: '11:30', category: 'WORK' },
        { title: 'Deep Work: Arquitectura & Soluciones', dayOfWeek: 3, startTime: '09:30', endTime: '11:30', category: 'WORK' }
      );
      tips.push('Agrupa tus reuniones en una sola franja horaria para proteger tus mañanas de desarrollo ininterrumpido.');
    } else if (workLower.includes('emprend') || workLower.includes('negoc') || workLower.includes('freelanc')) {
      habits.push(
        { name: 'Revisión matutina de prioridades y ventas (20m)', frequency: 'WEEKDAYS', category: 'Trabajo', reason: 'Mantiene visibilidad constante sobre ingresos y proyectos.' },
        { name: 'Contacto o seguimiento con clientes clave', frequency: 'WEEKDAYS', category: 'Trabajo', reason: 'Genera tracción comercial continua.' }
      );
      tasks.push(
        { title: 'Listar las 3 oportunidades comerciales de mayor retorno este mes', system: 'Trabajo', priority: 'URGENT_IMPORTANT' },
        { title: 'Enviar propuesta de valor a 3 prospectos estratégicos', system: 'Trabajo', priority: 'IMPORTANT' }
      );
      weeklyBlocks.push(
        { title: 'Bloque de Foco: Estrategia de Negocio', dayOfWeek: 1, startTime: '10:00', endTime: '12:00', category: 'WORK' },
        { title: 'Bloque Operativo: Clientes y Entregables', dayOfWeek: 4, startTime: '15:00', endTime: '17:00', category: 'WORK' }
      );
      tips.push('Aplica el principio 80/20: no arranques el día respondiendo mensajes operativos antes de completar tu tarea de mayor impacto.');
    } else {
      habits.push(
        { name: 'Planificación de prioridades del día (15m)', frequency: 'WEEKDAYS', category: 'Trabajo', reason: 'Claridad operativa antes de comenzar.' },
        { name: 'Cierre de pendientes y bandeja de entrada limpia', frequency: 'WEEKDAYS', category: 'Trabajo', reason: 'Desconexión sin estrés al finalizar el día.' }
      );
      tasks.push(
        { title: 'Organizar tareas pendientes de la semana en orden de impacto', system: 'Trabajo', priority: 'URGENT_IMPORTANT' },
        { title: 'Despejar bandeja de entrada y archivar documentación irrelevante', system: 'Trabajo', priority: 'IMPORTANT' }
      );
      weeklyBlocks.push(
        { title: 'Bloque de Trabajo Enfocado', dayOfWeek: 2, startTime: '10:00', endTime: '12:00', category: 'WORK' },
        { title: 'Revisión Semanal de Avance', dayOfWeek: 5, startTime: '16:00', endTime: '17:00', category: 'WORK' }
      );
      tips.push('Planifica tus mañanas el día anterior para comenzar con tracción inmediata y sin fatiga por decisión.');
    }
  }

  // 2. Si es Académico (Estudiante)
  if (enabledModules.includes('ACADEMIC')) {
    habits.push(
      { name: 'Estudio profundo con repaso activo (90m)', frequency: 'WEEKDAYS', category: 'Estudio', reason: 'Foco cognitivo óptimo para materias y parciales.' }
    );
    tasks.push(
      { title: 'Armar cronograma con fechas clave de parciales y entregas', system: 'Estudio', priority: 'URGENT_IMPORTANT' }
    );
    weeklyBlocks.push({
      title: 'Estudio Profundo: Materia Principal',
      dayOfWeek: 2,
      startTime: '16:00',
      endTime: '18:00',
      category: 'ACADEMIC',
    });
    tips.push('Usa la técnica de Active Recall para consolidar conceptos en menos tiempo.');
  }

  // 3. Pasatiempos / Creatividad
  if (enabledModules.includes('HOBBIES')) {
    habits.push(
      { name: `Espacio de pasatiempo y creación: ${primaryHobby} (45m)`, frequency: 'WEEKDAYS', category: 'Pasatiempo', reason: 'Desconexión activa y bienestar personal.' }
    );
    tasks.push(
      { title: `Dedicar sesión sin prisas a mi pasatiempo (${primaryHobby})`, system: 'Pasatiempo', priority: 'IMPORTANT' }
    );
    weeklyBlocks.push(
      { title: `Pasatiempo & Desconexión (${primaryHobby})`, dayOfWeek: 3, startTime: '18:30', endTime: '20:00', category: 'HOBBIES' },
      { title: `Tiempo Libre Creativo (${primaryHobby})`, dayOfWeek: 6, startTime: '16:00', endTime: '18:00', category: 'HOBBIES' }
    );
    tips.push('Proteger tiempo para tus pasatiempos no es ocio perdido: recarga tu dopamina y creatividad para rendir más en tu trabajo.');
  }

  // 4. Fitness / Deportes
  if (enabledModules.includes('FITNESS')) {
    habits.push(
      { name: 'Entrenamiento físico / Deporte (1h)', frequency: 'WEEKDAYS', category: 'Salud', reason: 'Vitalidad física, descarga de estrés y salud cardiovascular.' }
    );
    weeklyBlocks.push(
      { title: 'Entrenamiento Físico', dayOfWeek: 1, startTime: '18:00', endTime: '19:15', category: 'FITNESS' },
      { title: 'Entrenamiento Físico', dayOfWeek: 4, startTime: '18:00', endTime: '19:15', category: 'FITNESS' }
    );
    tips.push('La actividad física de fuerza o cardio regulariza tus niveles de cortisol y mejora el sueño profundo.');
  }

  // 5. Lectura
  if (enabledModules.includes('READING')) {
    habits.push(
      { name: 'Lectura sin pantallas antes de dormir (25m)', frequency: 'DAILY', category: 'Lectura', reason: 'Estímulo cognitivo y desconexión lumínica pre-descanso.' }
    );
    weeklyBlocks.push(
      { title: 'Lectura & Aprendizaje', dayOfWeek: 0, startTime: '10:30', endTime: '11:30', category: 'READING' }
    );
    tips.push('25 minutos de lectura diaria equivalen a más de 20 libros al año sin esfuerzo.');
  }

  // Base Hábitos personales de salud y descanso
  habits.push(
    { name: 'Descanso reparador de 7-8 horas', frequency: 'DAILY', category: 'Salud', reason: 'Base biológica innegociable para energía y lucidez.' }
  );

  const limitHabits = isExtended ? habits.slice(0, 6) : habits.slice(0, 4);
  const limitTasks = isExtended ? tasks.slice(0, 5) : tasks.slice(0, 3);
  const limitBlocks = isExtended ? weeklyBlocks.slice(0, 5) : weeklyBlocks.slice(0, 3);
  const limitTips = isExtended ? tips.slice(0, 4) : tips.slice(0, 2);

  const welcomeSummary = `Configuramos tu espacio de LifeFlow enfocado en: ${enabledModules.filter(m => !['HABITS', 'TASKS', 'PLANNER'].includes(m)).join(', ') || 'Hábitos y Planificación'}. ${!enabledModules.includes('ACADEMIC') ? 'Ocultamos la sección académica para mantener una interfaz limpia y libre de distracciones.' : 'Incluimos seguimiento académico para tus estudios.'}`;

  return {
    mode: isExtended ? 'CUSTOM_KEY' : 'FREE_TIER',
    enabledModules,
    welcomeSummary,
    welcomeTip: welcomeSummary,
    suggestedHabits: limitHabits,
    suggestedTasks: limitTasks,
    suggestedWeeklyBlocks: limitBlocks,
    tips: limitTips,
    productivityTips: limitTips,
  };
}

export class AiOnboardingController {
  /**
   * GET /api/ai/settings
   */
  public static async getSettings(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          customAiProvider: true,
          customAiApiKey: true,
          freeAiGenerationsUsed: true,
          profileContext: true,
          workDescription: true,
          hobbies: true,
          enabledModules: true,
        },
      });

      if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

      const hasCustomKey = Boolean(user.customAiApiKey && user.customAiApiKey.trim().length > 0);
      const maskedKey = hasCustomKey && user.customAiApiKey
        ? `••••••••${user.customAiApiKey.slice(-4)}`
        : null;

      const freeGenerationsLeft = Math.max(0, 3 - (user.freeAiGenerationsUsed || 0));

      let modulesList: string[] = ['HABITS', 'TASKS', 'PLANNER'];
      try {
        if (user.enabledModules) modulesList = JSON.parse(user.enabledModules);
      } catch (e) {
        // ignore
      }

      return res.json({
        provider: user.customAiProvider || (hasCustomKey ? 'GEMINI' : null),
        hasCustomKey,
        maskedKey,
        freeGenerationsLeft,
        freeGenerationsUsed: user.freeAiGenerationsUsed || 0,
        profileContext: user.profileContext,
        workDescription: user.workDescription,
        hobbies: user.hobbies,
        enabledModules: modulesList,
      });
    } catch (err: any) {
      console.error('Error in getAiSettings:', err);
      return res.status(500).json({ error: err.message || 'Error al obtener configuración de IA' });
    }
  }

  /**
   * PATCH /api/ai/settings
   */
  public static async updateSettings(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const { provider, apiKey } = req.body;

      const cleanProvider = provider === 'OPENAI' ? 'OPENAI' : provider === 'GEMINI' ? 'GEMINI' : null;
      const cleanApiKey = typeof apiKey === 'string' && apiKey.trim().length > 0 ? apiKey.trim() : null;

      const updated = await prisma.user.update({
        where: { id: userId },
        data: {
          customAiProvider: cleanApiKey ? (cleanProvider || 'GEMINI') : null,
          customAiApiKey: cleanApiKey,
        },
        select: {
          customAiProvider: true,
          customAiApiKey: true,
          freeAiGenerationsUsed: true,
        },
      });

      const hasCustomKey = Boolean(updated.customAiApiKey);
      const maskedKey = hasCustomKey && updated.customAiApiKey
        ? `••••••••${updated.customAiApiKey.slice(-4)}`
        : null;

      return res.json({
        success: true,
        provider: updated.customAiProvider,
        hasCustomKey,
        maskedKey,
        freeGenerationsLeft: Math.max(0, 3 - (updated.freeAiGenerationsUsed || 0)),
      });
    } catch (err: any) {
      console.error('Error in updateAiSettings:', err);
      return res.status(500).json({ error: err.message || 'Error al actualizar configuración de IA' });
    }
  }

  /**
   * PATCH /api/user/modules
   * Permite activar o desactivar módulos en cualquier momento desde Configuración
   */
  public static async updateModules(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const { enabledModules } = req.body;
      if (!Array.isArray(enabledModules)) {
        return res.status(400).json({ error: 'enabledModules debe ser un arreglo de strings' });
      }

      // Asegurar módulos base
      const modulesSet = new Set(enabledModules.map(String));
      modulesSet.add('HABITS');
      modulesSet.add('TASKS');
      modulesSet.add('PLANNER');

      const sanitizedList = Array.from(modulesSet);
      const modulesStr = JSON.stringify(sanitizedList);

      const updated = await prisma.user.update({
        where: { id: userId },
        data: { enabledModules: modulesStr },
        select: {
          id: true,
          email: true,
          name: true,
          enabledModules: true,
          workDescription: true,
          hobbies: true,
          hasCompletedOnboarding: true,
        },
      });

      return res.json({
        success: true,
        enabledModules: sanitizedList,
        user: updated,
      });
    } catch (err: any) {
      console.error('Error in updateModules:', err);
      return res.status(500).json({ error: err.message || 'Error al actualizar módulos' });
    }
  }

  /**
   * POST /api/ai/onboarding-plan
   * Genera el plan personalizado usando Gemini BYOK o cupo gratuito
   */
  public static async generatePlan(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const {
        workTypes,
        workDetail,
        hobbyTags,
        hobbyDetail,
        mainGoal,
        // Compatibilidad con llamadas previas
        roleTags,
        goalsText,
        studyDetail,
        isStudent,
        isStudying,
        enabledModules: reqEnabledModules,
      } = req.body;

      const rawWorkTypes: string[] = Array.isArray(workTypes)
        ? workTypes
        : Array.isArray(roleTags)
        ? roleTags
        : [];
      const cleanWorkDetail = typeof workDetail === 'string' ? workDetail.trim() : '';
      const cleanStudyDetail = typeof studyDetail === 'string' ? studyDetail.trim() : '';
      const rawHobbyTags: string[] = Array.isArray(hobbyTags) ? hobbyTags : [];
      const cleanHobbyDetail = typeof hobbyDetail === 'string' ? hobbyDetail.trim() : '';
      const cleanGoal = typeof mainGoal === 'string' ? mainGoal.trim() : (typeof goalsText === 'string' ? goalsText.trim() : '');

      // Determinar enabledModules automáticamente
      const calculatedModules = new Set<string>(['HABITS', 'TASKS', 'PLANNER']);

      // 1. Académico / Universidad / Exámenes / Estudiante
      const academicKeywords = /estud|univ|facult|carrera|acad[eé]m/i;
      const isAcademic =
        Boolean(isStudent || isStudying) ||
        cleanStudyDetail.length > 0 ||
        rawWorkTypes.some((w) => academicKeywords.test(w)) ||
        academicKeywords.test(cleanWorkDetail) ||
        (Array.isArray(reqEnabledModules) && reqEnabledModules.includes('ACADEMIC'));

      if (isAcademic) {
        calculatedModules.add('ACADEMIC');
      }

      // 2. Trabajo / Proyectos
      const workKeywords = /emple|ofic|prog|dev|tech|emprend|negoc|freelanc|comerc|oficio|trabaj/i;
      const isWork = rawWorkTypes.some((w) => workKeywords.test(w)) || cleanWorkDetail.length > 0 || rawWorkTypes.length > 0;
      if (isWork) {
        calculatedModules.add('WORK');
      }

      // 3. Pasatiempos
      const hobbyKeywords = /arte|m[uú]sic|videojueg|jueg|game|tech|proyect|aire libre|viaje|hobby|pasatiemp/i;
      const isHobby = rawHobbyTags.some((h) => hobbyKeywords.test(h)) || cleanHobbyDetail.length > 0;
      if (isHobby) {
        calculatedModules.add('HOBBIES');
      }

      // 4. Fitness / Deporte (Solo si fue solicitado explícitamente)
      const fitnessKeywords = /gym|gimnas|deport|fitness|correr|running|pesas|entrenam/i;
      const isFitness =
        (Array.isArray(reqEnabledModules) && reqEnabledModules.includes('FITNESS')) ||
        rawHobbyTags.some((h) => fitnessKeywords.test(h)) ||
        fitnessKeywords.test(cleanHobbyDetail);
      if (isFitness) {
        calculatedModules.add('FITNESS');
      }

      // 5. Lectura
      const readingKeywords = /lect|libro|read/i;
      const isReading = rawHobbyTags.some((h) => readingKeywords.test(h)) || readingKeywords.test(cleanHobbyDetail);
      if (isReading) {
        calculatedModules.add('READING');
      }

      const enabledModules = Array.from(calculatedModules);

      // Persistir contexto de perfil del usuario
      const contextString = JSON.stringify({
        workTypes: rawWorkTypes,
        workDetail: cleanWorkDetail,
        studyDetail: cleanStudyDetail,
        isStudent: isAcademic,
        hobbyTags: rawHobbyTags,
        hobbyDetail: cleanHobbyDetail,
        mainGoal: cleanGoal,
        enabledModules,
      });

      const user = await prisma.user.update({
        where: { id: userId },
        data: {
          profileContext: contextString,
          workDescription: cleanWorkDetail || rawWorkTypes.join(', ') || null,
          hobbies: cleanHobbyDetail || rawHobbyTags.join(', ') || null,
        },
        select: {
          id: true,
          customAiProvider: true,
          customAiApiKey: true,
          freeAiGenerationsUsed: true,
        },
      });

      const hasCustomKey = Boolean(user.customAiApiKey && user.customAiApiKey.trim().length > 0);

      // Verificación de cuota gratuita si no tiene API Key propia
      if (!hasCustomKey && (user.freeAiGenerationsUsed || 0) >= 3) {
        return res.status(402).json({
          code: 'FREE_AI_LIMIT_REACHED',
          message: 'Agotaste tus 3 generaciones gratuitas. Agregá tu propia API Key de Gemini u OpenAI gratis para seguir usando la IA sin límites.',
        });
      }

      const isExtended = hasCustomKey;

      const systemPrompt = `Actúa como Principal Product & Performance Coach en LifeFlow.
El usuario ingresó su perfil de trabajo y pasatiempos:
- Trabajo / Ocupación: ${rawWorkTypes.join(', ')} ${cleanWorkDetail ? `(${cleanWorkDetail})` : ''}
- Pasatiempos / Actividades: ${rawHobbyTags.join(', ')} ${cleanHobbyDetail ? `(${cleanHobbyDetail})` : ''}
- Objetivo principal: "${cleanGoal || 'Optimizar mi tiempo, foco y equilibrio entre trabajo y descanso'}"
- Módulos activos asignados: ${enabledModules.join(', ')}

REGLAS DE MODULARIDAD ESTRICTAS:
${!enabledModules.includes('ACADEMIC') ? '- El usuario NO estudia ni tiene exámenes. NO incluyas ninguna referencia académica ni de parciales ni de materias.' : '- El usuario estudia. Puedes incluir bloques y tareas de estudio profundo y parciales.'}
${!enabledModules.includes('FITNESS') ? '- NO sugerir gimnasio si no practica deporte.' : '- Sugerir hábito y bloque semanal de entrenamiento/deporte.'}
${!enabledModules.includes('READING') ? '- NO forzar lectura si no lo eligió.' : '- Incluir hábito de lectura.'}

Debes responder EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta (sin markdown, sin explicaciones):
{
  "enabledModules": ${JSON.stringify(enabledModules)},
  "welcomeSummary": "Resumen conciso y empático de cómo quedó configurado su espacio según su trabajo y pasatiempos",
  "suggestedHabits": [
    {
      "name": "Nombre conciso y claro del hábito",
      "frequency": "DAILY o WEEKDAYS",
      "category": "Trabajo | Pasatiempo | Salud | Lectura | Descanso"
    }
  ],
  "suggestedTasks": [
    {
      "title": "Primera tarea accionable de alto impacto",
      "system": "Trabajo | Pasatiempo | Personal",
      "priority": "URGENT_IMPORTANT o IMPORTANT"
    }
  ],
  "suggestedWeeklyBlocks": [
    {
      "title": "Nombre del bloque sugerido (ej: Deep Work / Proyecto personal / Entrenamiento)",
      "dayOfWeek": 1,
      "startTime": "18:00",
      "endTime": "19:30",
      "category": "WORK o HOBBIES o FITNESS o ACADEMIC"
    }
  ],
  "tips": [
    "Tip 1 adaptado a su trabajo",
    "Tip 2 adaptado a sus pasatiempos"
  ]
}
Genera entre 4 y 6 hábitos sugeridos, 3 y 5 tareas Kanban, 2 y 4 bloques semanales realistas (dayOfWeek 1=Lunes, 2=Martes, etc.), y 3 tips de alto valor.`;

      let generatedPlan: any = null;

      // 1. MODO BYOK: Clave propia del usuario
      if (hasCustomKey && user.customAiApiKey) {
        const provider = (user.customAiProvider || 'GEMINI').toUpperCase();
        try {
          if (provider === 'OPENAI') {
            const openai = new OpenAI({ apiKey: user.customAiApiKey });
            const completion = await openai.chat.completions.create({
              model: 'gpt-4o-mini',
              messages: [{ role: 'user', content: systemPrompt }],
              response_format: { type: 'json_object' },
              temperature: 0.7,
            });
            const content = completion.choices[0]?.message?.content;
            if (content) generatedPlan = JSON.parse(content);
          } else {
            // Google Gemini BYOK
            const genAI = new GoogleGenerativeAI(user.customAiApiKey);
            const model = genAI.getGenerativeModel({
              model: 'gemini-2.5-flash',
              generationConfig: { responseMimeType: 'application/json' },
            });
            const result = await model.generateContent(systemPrompt);
            const text = result.response.text();
            if (text) generatedPlan = JSON.parse(text);
          }
        } catch (apiErr: any) {
          console.warn('Fallo en API Key del usuario, usando generador determinístico:', apiErr.message);
          generatedPlan = getDeterministicPlan(rawWorkTypes, cleanWorkDetail, rawHobbyTags, cleanHobbyDetail, cleanGoal, enabledModules, true);
        }
      } else {
        // 2. MODO GRATUITO: Usa servidor con gemini-2.5-flash o fallback determinístico
        const serverKey = process.env.GEMINI_API_KEY;
        if (serverKey && serverKey.trim().length > 5) {
          try {
            const genAI = new GoogleGenerativeAI(serverKey);
            const model = genAI.getGenerativeModel({
              model: 'gemini-2.5-flash',
              generationConfig: { responseMimeType: 'application/json' },
            });
            const result = await model.generateContent(systemPrompt);
            const text = result.response.text();
            if (text) generatedPlan = JSON.parse(text);
          } catch (serverAiErr: any) {
            console.warn('Fallo en Gemini del servidor, activando motor determinístico:', serverAiErr.message);
            generatedPlan = getDeterministicPlan(rawWorkTypes, cleanWorkDetail, rawHobbyTags, cleanHobbyDetail, cleanGoal, enabledModules, false);
          }
        } else {
          generatedPlan = getDeterministicPlan(rawWorkTypes, cleanWorkDetail, rawHobbyTags, cleanHobbyDetail, cleanGoal, enabledModules, false);
        }

        // Incrementar contador de usos gratuitos
        await prisma.user.update({
          where: { id: userId },
          data: { freeAiGenerationsUsed: { increment: 1 } },
        });
      }

      // Si por alguna anomalía generatedPlan sigue nulo o inválido, fallback seguro
      if (!generatedPlan || !Array.isArray(generatedPlan.suggestedHabits)) {
        generatedPlan = getDeterministicPlan(rawWorkTypes, cleanWorkDetail, rawHobbyTags, cleanHobbyDetail, cleanGoal, enabledModules, isExtended);
      }

      // Asegurar campos normalizados
      generatedPlan.mode = isExtended ? 'CUSTOM_KEY' : 'FREE_TIER';
      generatedPlan.enabledModules = enabledModules;
      generatedPlan.welcomeSummary = generatedPlan.welcomeSummary || generatedPlan.welcomeTip || 'Espacio configurado a tu medida.';
      generatedPlan.welcomeTip = generatedPlan.welcomeSummary;
      generatedPlan.tips = Array.isArray(generatedPlan.tips) ? generatedPlan.tips : (generatedPlan.productivityTips || []);
      generatedPlan.productivityTips = generatedPlan.tips;
      generatedPlan.suggestedWeeklyBlocks = Array.isArray(generatedPlan.suggestedWeeklyBlocks) ? generatedPlan.suggestedWeeklyBlocks : [];

      return res.json(generatedPlan);
    } catch (err: any) {
      console.error('Error in generatePlan:', err);
      return res.status(500).json({ error: err.message || 'Error al generar plan con IA' });
    }
  }

  /**
   * POST /api/ai/apply-plan
   * Aplica atómicamente la configuración, hábitos, tareas y bloques semanales en la cuenta del usuario
   */
  public static async applyPlan(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const {
        workDescription,
        hobbies,
        enabledModules,
        habits,
        tasks,
        weeklyBlocks,
        subjects,
        books,
        studyDetail,
        isStudent,
        isStudying,
      } = req.body;

      const habitsList = Array.isArray(habits) ? habits : [];
      const tasksList = Array.isArray(tasks) ? tasks : [];
      const blocksList = Array.isArray(weeklyBlocks) ? weeklyBlocks : [];
      const subjectsList = Array.isArray(subjects) ? subjects : [];
      const booksList = Array.isArray(books) ? books : [];
      const cleanStudyDetail = typeof studyDetail === 'string' ? studyDetail.trim() : '';
      const isStudentFlag = Boolean(isStudent || isStudying);
      const studentKeywords = /estud|univ|facult|carrera|acad[eé]m/i;
      const hasAcademicContext =
        isStudentFlag ||
        cleanStudyDetail.length > 0 ||
        subjectsList.length > 0 ||
        studentKeywords.test(String(workDescription || ''));

      const modulesSet = new Set<string>(['HABITS', 'TASKS', 'PLANNER']);
      if (Array.isArray(enabledModules)) {
        enabledModules.forEach((m) => modulesSet.add(String(m)));
      } else if (typeof enabledModules === 'string') {
        try {
          const parsed = JSON.parse(enabledModules);
          if (Array.isArray(parsed)) parsed.forEach((m) => modulesSet.add(String(m)));
          else modulesSet.add(enabledModules);
        } catch {
          modulesSet.add(enabledModules);
        }
      }
      if (hasAcademicContext) {
        modulesSet.add('ACADEMIC');
      }
      const isFitnessEnabled = modulesSet.has('FITNESS');
      const modulesStr = JSON.stringify(Array.from(modulesSet));

      const updatedUser = await prisma.$transaction(async (tx) => {
        // 1. Guardar módulos, perfil y marcar onboarding completado
        const existingUser = await tx.user.findUnique({
          where: { id: userId },
          select: { profileContext: true },
        });

        let updatedContext: any = {};
        if (existingUser?.profileContext) {
          try {
            updatedContext = JSON.parse(existingUser.profileContext);
          } catch {}
        }
        if (cleanStudyDetail) {
          updatedContext.studyDetail = cleanStudyDetail;
        }
        if (hasAcademicContext) {
          updatedContext.isStudent = true;
          updatedContext.enabledModules = Array.from(modulesSet);
        }

        const user = await tx.user.update({
          where: { id: userId },
          data: {
            hasCompletedOnboarding: true,
            enabledModules: modulesStr,
            profileContext: JSON.stringify(updatedContext),
            ...(typeof workDescription === 'string' ? { workDescription: workDescription.trim() } : {}),
            ...(typeof hobbies === 'string' ? { hobbies: hobbies.trim() } : {}),
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            plan: true,
            hasCompletedOnboarding: true,
            workDescription: true,
            hobbies: true,
            enabledModules: true,
          },
        });

        // 2. Insertar hábitos seleccionados (Idempotente y filtrado por fitness)
        for (const h of habitsList) {
          if (!h.name || typeof h.name !== 'string') continue;
          const cleanName = h.name.trim();
          const category = mapToCategoryEnum(h.category);

          // Prohibido auto-inyectar deportes/fitness si el usuario no activó FITNESS
          if (category === Category.FITNESS && !isFitnessEnabled) {
            continue;
          }

          // Evitar duplicados: no insertar si ya existe un hábito con el mismo nombre para este usuario
          const existingHabit = await tx.habitDefinition.findFirst({
            where: {
              userId,
              name: { equals: cleanName, mode: 'insensitive' },
            },
          });
          if (existingHabit) continue;

          const slug = cleanName
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '_')
            .replace(/_+/g, '_')
            .substring(0, 30);
          const key = `${slug}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const targetDays = h.frequency === 'WEEKDAYS' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];

          await tx.habitDefinition.create({
            data: {
              userId,
              key,
              name: cleanName,
              category,
              targetDays,
              streakDays: 0,
            },
          });
        }

        // 3. Insertar tareas seleccionadas (Idempotente)
        for (const t of tasksList) {
          if (!t.title || typeof t.title !== 'string') continue;
          const cleanTitle = t.title.trim();

          const existingTask = await tx.projectTask.findFirst({
            where: {
              userId,
              title: { equals: cleanTitle, mode: 'insensitive' },
            },
          });
          if (existingTask) continue;

          await tx.projectTask.create({
            data: {
              userId,
              title: cleanTitle,
              system: t.system || 'Trabajo',
              status: 'TODO',
              priority: t.priority === 'URGENT_IMPORTANT' ? 'URGENT_IMPORTANT' : 'IMPORTANT',
            },
          });
        }

        // 4. Insertar bloques semanales (FixedRoutine) seleccionados (Idempotente)
        for (const b of blocksList) {
          if (!b.title || typeof b.title !== 'string') continue;
          const cleanTitle = b.title.trim();
          const category = mapToCategoryEnum(b.category);

          // Prohibido auto-inyectar deportes/fitness si el usuario no activó FITNESS
          if (category === Category.FITNESS && !isFitnessEnabled) {
            continue;
          }

          const dayOfWeek = typeof b.dayOfWeek === 'number' ? b.dayOfWeek : 1;
          const startTime = b.startTime || '18:00';
          const endTime = b.endTime || '19:30';

          // Evitar duplicados: verificar (userId, dayOfWeek, startTime, title)
          const existingRoutine = await tx.fixedRoutine.findFirst({
            where: {
              userId,
              dayOfWeek,
              startTime,
              title: { equals: cleanTitle, mode: 'insensitive' },
            },
          });
          if (existingRoutine) continue;

          await tx.fixedRoutine.create({
            data: {
              userId,
              title: cleanTitle,
              category,
              dayOfWeek,
              startTime,
              endTime,
              isFlexible: false,
            },
          });
        }

        // 5. Insertar materias académicas si aplica
        for (const s of subjectsList) {
          const name = (typeof s === 'string' ? s : s?.name || '').trim();
          if (!name) continue;
          await tx.academicSubject.upsert({
            where: { name },
            update: {},
            create: {
              name,
              progressPerc: 0,
              syllabus: [],
            },
          });
          await tx.academicProgress.upsert({
            where: { subject: name },
            update: {},
            create: {
              subject: name,
              progressPerc: 0,
            },
          });
        }

        // 6. Insertar libros iniciales si aplica
        for (const b of booksList) {
          const title = (typeof b === 'string' ? b : b?.title || '').trim();
          if (!title) continue;
          const author = (typeof b === 'object' && b.author ? b.author : 'Desconocido').trim();
          await tx.book.create({
            data: {
              userId,
              title,
              author,
              totalPages: typeof b === 'object' && b.totalPages ? Number(b.totalPages) : 300,
              currentPage: 0,
              status: 'READING',
              category: typeof b === 'object' && b.category ? b.category : 'General',
            },
          });
        }

        return user;
      });

      return res.status(201).json({
        success: true,
        user: updatedUser,
        habitsCreated: habitsList.length,
        tasksCreated: tasksList.length,
        blocksCreated: blocksList.length,
        subjectsCreated: subjectsList.length,
        booksCreated: booksList.length,
      });
    } catch (err: any) {
      console.error('Error in applyPlan:', err);
      return res.status(500).json({ error: err.message || 'Error al aplicar plan' });
    }
  }
}
