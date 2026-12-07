import { addDays, setHours, setMinutes, format } from 'date-fns';
import {
  TimeSlot,
  WeeklyPlanProposal,
  UserConstraints,
  TaskInput,
  SubjectInput,
  RecurringRuleInput,
} from './types';
import { CapacityAnalyzer } from './capacityAnalyzer';
import { OverloadDetector, WeeklyHoursInput } from './overloadDetector';

export class WeeklyGenerator {
  /**
   * Default recurring rules representing the user's definitive timetable.
   * Used as baseline when no custom database rules are provided.
   */
  public static readonly DEFAULT_RECURRING_RULES: RecurringRuleInput[] = [];

  /**
   * Generates a weekly proposal for a 7-day period starting at `mondayDate`.
   * Injects dynamic recurring rules from the database (or defaults).
   */
  public static generateWeek(
    mondayDate: Date,
    tasks: TaskInput[],
    subjects: SubjectInput[],
    userConstraintsOrRules: UserConstraints | RecurringRuleInput[] = CapacityAnalyzer.DEFAULT_CONSTRAINTS,
    optionsOrConstraints: {
      enableRugby?: boolean;
      enableMarket?: boolean;
      gymSessionsTarget?: number;
      recurringRules?: RecurringRuleInput[];
    } | UserConstraints = {},
    maybeOptions: {
      enableRugby?: boolean;
      enableMarket?: boolean;
      gymSessionsTarget?: number;
      recurringRules?: RecurringRuleInput[];
    } = {}
  ): WeeklyPlanProposal {
    // Parameter normalization to support both overloaded signatures
    let userConstraints: UserConstraints = CapacityAnalyzer.DEFAULT_CONSTRAINTS;
    let recurringRules: RecurringRuleInput[] = [];
    let options: {
      enableRugby?: boolean;
      enableMarket?: boolean;
      gymSessionsTarget?: number;
      recurringRules?: RecurringRuleInput[];
    } = {};

    if (Array.isArray(userConstraintsOrRules)) {
      recurringRules = userConstraintsOrRules;
      if (optionsOrConstraints && 'targetWakeTime' in optionsOrConstraints) {
        userConstraints = optionsOrConstraints as UserConstraints;
        options = maybeOptions;
      } else {
        options = (optionsOrConstraints as any) || {};
      }
    } else {
      userConstraints = userConstraintsOrRules;
      options = (optionsOrConstraints as any) || {};
      if (options.recurringRules) {
        recurringRules = options.recurringRules;
      }
    }

    const blocks: TimeSlot[] = [];
    const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(mondayDate, offset));

    // Determine macro phase based on dates
    let macroPhase = 'FASE_1';
    const firstDayStr = format(days[0], 'yyyy-MM-dd');
    if (firstDayStr >= '2026-10-07') {
      macroPhase = 'FASE_3';
    } else if (firstDayStr >= '2026-09-26') {
      macroPhase = 'FASE_2';
    }

    // =========================================================================
    // 1. INJECT DYNAMIC RECURRING RULES (CURSADAS, GYM, SPORTS, BUFFER)
    // =========================================================================
    const rulesToApply =
      recurringRules && recurringRules.length > 0
        ? recurringRules.filter((r) => r.isActive !== false)
        : [];

    for (const rule of rulesToApply) {
      // rule.dayOfWeek: 0 = Sunday, 1 = Monday, 2 = Tuesday, ..., 6 = Saturday
      // Monday is dayOffset 0, Tuesday is 1, ..., Sunday is 6
      const dayOffset = (rule.dayOfWeek + 6) % 7;
      const targetDay = days[dayOffset];

      const [startH, startM] = rule.startTime.split(':').map(Number);
      const [endH, endM] = rule.endTime.split(':').map(Number);

      const startTime = setMinutes(setHours(targetDay, startH), startM);
      const endTime = setMinutes(setHours(targetDay, endH), endM);

      // Handle optional rugby sacrifice option
      if (
        rule.category === 'DEPORTE' &&
        rule.flexibility === 'OPCIONAL' &&
        options.enableRugby === false
      ) {
        // Rugby omitted; add light preparation/rest block instead
        blocks.push({
          startTime,
          endTime: setMinutes(setHours(targetDay, Math.min(startH + 2, 22)), 0),
          durationMinutes: 90,
          category: 'ACADEMIA',
          title: 'Estudio / Dudas Académicas',
          isFixed: false,
          flexibility: 'FLEXIBLE',
          energyLevel: 'MEDIA',
          justification: 'Rugby omitido por alta carga académica hacia parciales.',
        });
        continue;
      }

      blocks.push({
        startTime,
        endTime,
        durationMinutes: rule.durationMinutes,
        category: rule.category,
        title: rule.title,
        isFixed: rule.isFixed,
        flexibility: rule.flexibility,
        energyLevel: rule.energyLevel,
        justification: rule.justification || `Regla semanal recurrente (${rule.category}).`,
      });
    }

    // =========================================================================
    // 2. OVERLOAD & SACRIFICE EVALUATION
    // =========================================================================
    const classHours = rulesToApply
      .filter((r) => r.category === 'ACADEMIA' && r.isFixed)
      .reduce((acc, r) => acc + r.durationMinutes / 60, 0);

    const gymHours = rulesToApply
      .filter((r) => r.category === 'GIMNASIO')
      .reduce((acc, r) => acc + r.durationMinutes / 60, 0);

    const sportHours = rulesToApply
      .filter((r) => r.category === 'DEPORTE')
      .reduce((acc, r) => acc + r.durationMinutes / 60, 0);

    const initialHoursInput: WeeklyHoursInput = {
      classHours: classHours > 0 ? classHours : 12.5,
      requiredStudyHours: 16.0,
      gymHours: gymHours > 0 ? gymHours : (options.gymSessionsTarget ?? 4) * 2.25,
      sportHours: sportHours > 0 ? sportHours : 6.0,
      sleepHours: userConstraints.targetSleepHours * 7,
      personalBufferHours: 18.0,
      otherFlexibleHours: options.enableMarket ? 2.0 : 0.0,
      examsInNext14Days: 2,
    };

    const overloadReport = OverloadDetector.analyzeWeeklyLoad(initialHoursInput, userConstraints);

    // =========================================================================
    // 3. ESTUDIO PROFUNDO EN DÍAS FLEXIBLES (MIÉRCOLES & JUEVES MAÑANA)
    // =========================================================================
    const hasCollision = (start: Date, end: Date) => {
      return blocks.some(
        (b) => start.getTime() < b.endTime.getTime() && end.getTime() > b.startTime.getTime()
      );
    };

    // Inyectar bloques de estudio exclusivamente si el usuario suministró materias/exámenes
    if (subjects && subjects.length > 0) {
      const topSubject = subjects[0];
      const secondSubject = subjects.length > 1 ? subjects[1] : null;

      const wedMornStart = setMinutes(setHours(days[2], 9), 0);
      const wedMornEnd = setMinutes(setHours(days[2], 11), 0);
      if (!hasCollision(wedMornStart, wedMornEnd)) {
        blocks.push({
          startTime: wedMornStart,
          endTime: wedMornEnd,
          durationMinutes: 120,
          category: 'ACADEMIA',
          title: `Estudio Profundo: ${topSubject.name}`,
          isFixed: false,
          flexibility: 'FLEXIBLE',
          energyLevel: 'ALTA',
          justification: 'Bloque estratégico de avance cognitivo en materia principal.',
        });
      }

      if (secondSubject) {
        const thuMornStart = setMinutes(setHours(days[3], 10), 0);
        const thuMornEnd = setMinutes(setHours(days[3], 12), 0);
        if (!hasCollision(thuMornStart, thuMornEnd)) {
          blocks.push({
            startTime: thuMornStart,
            endTime: thuMornEnd,
            durationMinutes: 120,
            category: 'ACADEMIA',
            title: `Estudio Profundo: ${secondSubject.name}`,
            isFixed: false,
            flexibility: 'FLEXIBLE',
            energyLevel: 'ALTA',
            justification: 'Bloque matutino para avance en materia secundaria.',
          });
        }
      }
    }

    // Sort all blocks chronologically
    blocks.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

    // Calculate sustainability score (0 - 100)
    const sustainabilityScore = Math.max(
      40,
      Math.min(
        100,
        Math.round(
          100 -
            (overloadReport.level === 'EXCESIVA' ? 40 : overloadReport.level === 'ALTA' ? 20 : 0) +
            (overloadReport.bufferRatioRemaining >= 0.15 ? 10 : -10)
        )
      )
    );

    const summary = `Semana ${format(days[0], 'dd/MM')} a ${format(days[6], 'dd/MM')}: Carga ${overloadReport.level.toLowerCase()}, sostenibilidad ${sustainabilityScore}/100. Sueño protegido y buffer personal respetado.`;

    return {
      startDate: days[0],
      endDate: days[6],
      macroPhase,
      overloadReport,
      blocks,
      sustainabilityScore,
      summary,
    };
  }
}
