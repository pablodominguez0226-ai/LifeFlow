import { PrismaClient, Category } from '@prisma/client';

const prisma = new PrismaClient();

async function runDeduplication() {
  console.log('--- INICIANDO DEDUPLICACIÓN SEGURA ---');

  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      enabledModules: true,
      hobbies: true,
      workDescription: true,
      profileContext: true,
    },
  });

  const fitnessKeywords = /gym|gimnas|deport|fitness|correr|running|pesas|fútbol|rugby/i;

  for (const user of users) {
    console.log(`\nProcesando usuario: ${user.email} (${user.id})`);

    let modules: string[] = [];
    try {
      modules = typeof user.enabledModules === 'string'
        ? JSON.parse(user.enabledModules)
        : (user.enabledModules || []);
    } catch {
      modules = [];
    }

    // Comprobar si el usuario realmente pidió fitness
    const hobbiesText = `${user.hobbies || ''} ${user.workDescription || ''} ${user.profileContext || ''}`;
    const userExplicitlyWantsFitness = fitnessKeywords.test(hobbiesText);

    if (!userExplicitlyWantsFitness && modules.includes('FITNESS')) {
      console.log(`  -> El usuario no pidió deportes/fitness en su perfil. Removiendo FITNESS de enabledModules.`);
      modules = modules.filter((m) => m !== 'FITNESS');
      await prisma.user.update({
        where: { id: user.id },
        data: { enabledModules: JSON.stringify(modules) },
      });
    }

    const hasFitness = modules.includes('FITNESS');

    // 1. DEDUPLICAR Y LIMPIAR FixedRoutine
    const routines = await prisma.fixedRoutine.findMany({
      where: { userId: user.id },
      orderBy: { id: 'asc' },
    });

    const seenRoutines = new Map<string, string>(); // key -> id to keep
    const routineIdsToDelete: string[] = [];

    for (const r of routines) {
      // Si el usuario no tiene FITNESS activo y la rutina es de FITNESS auto-generada
      if (!hasFitness && r.category === Category.FITNESS) {
        routineIdsToDelete.push(r.id);
        console.log(`  -> Eliminando FixedRoutine de FITNESS no pedida: "${r.title}" (ID: ${r.id})`);
        continue;
      }

      const key = `${r.dayOfWeek}-${r.startTime}-${r.title.trim().toLowerCase()}`;
      if (seenRoutines.has(key)) {
        routineIdsToDelete.push(r.id);
        console.log(`  -> Eliminando FixedRoutine duplicada: "${r.title}" día ${r.dayOfWeek} ${r.startTime} (ID: ${r.id})`);
      } else {
        seenRoutines.set(key, r.id);
      }
    }

    if (routineIdsToDelete.length > 0) {
      await prisma.fixedRoutine.deleteMany({
        where: { id: { in: routineIdsToDelete } },
      });
      console.log(`  Total FixedRoutines eliminadas: ${routineIdsToDelete.length}`);
    }

    // 2. DEDUPLICAR Y LIMPIAR HabitDefinition
    const habits = await prisma.habitDefinition.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
    });

    const seenHabits = new Map<string, string>(); // name -> id to keep
    const habitIdsToDelete: string[] = [];

    for (const h of habits) {
      const cleanName = h.name.trim().toLowerCase();

      // Si el usuario no tiene FITNESS activo y el hábito es de FITNESS auto-generado
      if (!hasFitness && (h.category === Category.FITNESS || fitnessKeywords.test(cleanName))) {
        habitIdsToDelete.push(h.id);
        console.log(`  -> Eliminando HabitDefinition de FITNESS no pedida: "${h.name}" (ID: ${h.id})`);
        continue;
      }

      if (seenHabits.has(cleanName)) {
        habitIdsToDelete.push(h.id);
        console.log(`  -> Eliminando HabitDefinition duplicada: "${h.name}" (ID: ${h.id})`);
      } else {
        seenHabits.set(cleanName, h.id);
      }
    }

    if (habitIdsToDelete.length > 0) {
      await prisma.habitDefinition.deleteMany({
        where: { id: { in: habitIdsToDelete } },
      });
      console.log(`  Total HabitDefinitions eliminadas: ${habitIdsToDelete.length}`);
    }

    // 3. LIMPIAR PlannedSlots DUPLICADOS O DE FITNESS SI NO APLICA
    const slots = await prisma.plannedSlot.findMany({
      where: { userId: user.id },
      orderBy: { start: 'asc' },
    });

    const seenSlots = new Map<string, string>();
    const slotIdsToDelete: string[] = [];

    for (const s of slots) {
      if (!hasFitness && s.category === Category.FITNESS) {
        slotIdsToDelete.push(s.id);
        continue;
      }

      const slotKey = `${s.start.toISOString()}-${s.title.trim().toLowerCase()}`;
      if (seenSlots.has(slotKey)) {
        slotIdsToDelete.push(s.id);
      } else {
        seenSlots.set(slotKey, s.id);
      }
    }

    if (slotIdsToDelete.length > 0) {
      await prisma.plannedSlot.deleteMany({
        where: { id: { in: slotIdsToDelete } },
      });
      console.log(`  Total PlannedSlots duplicados/limpiados: ${slotIdsToDelete.length}`);
    }
  }

  console.log('\n--- DEDUPLICACIÓN COMPLETADA CON ÉXITO ---');
}

runDeduplication()
  .catch((err) => {
    console.error('Error durante la deduplicación:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
