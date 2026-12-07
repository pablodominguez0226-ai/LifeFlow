import { PrismaClient, Role, PlanTier } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('--- INICIANDO FACTORY RESET DE BASE DE DATOS LIFEFLOW ---');

  // 1. Vaciar todas las tablas de datos operativos
  console.log('1. Vaciando tablas de datos operativos...');
  const deletedHabitLogs = await prisma.habitLog.deleteMany();
  console.log(`- HabitLog eliminados: ${deletedHabitLogs.count}`);

  const deletedHabitDefinitions = await prisma.habitDefinition.deleteMany();
  console.log(`- HabitDefinition eliminados: ${deletedHabitDefinitions.count}`);

  const deletedBooks = await prisma.book.deleteMany();
  console.log(`- Book eliminados: ${deletedBooks.count}`);

  const deletedProjectTasks = await prisma.projectTask.deleteMany();
  console.log(`- ProjectTask eliminados: ${deletedProjectTasks.count}`);

  const deletedExams = await prisma.exam.deleteMany();
  console.log(`- Exam eliminados: ${deletedExams.count}`);

  const deletedPlannedSlots = await prisma.plannedSlot.deleteMany();
  console.log(`- PlannedSlot eliminados: ${deletedPlannedSlots.count}`);

  const deletedWeeklyPlans = await prisma.weeklyPlan.deleteMany();
  console.log(`- WeeklyPlan eliminados: ${deletedWeeklyPlans.count}`);

  const deletedFixedRoutines = await prisma.fixedRoutine.deleteMany();
  console.log(`- FixedRoutine eliminados: ${deletedFixedRoutines.count}`);

  const deletedManualPayments = await prisma.manualPayment.deleteMany();
  console.log(`- ManualPayment eliminados: ${deletedManualPayments.count}`);

  // Limpiar también progreso de materias si hubiera
  const deletedAcademicProgress = await prisma.academicProgress.deleteMany();
  console.log(`- AcademicProgress eliminados: ${deletedAcademicProgress.count}`);

  const deletedAcademicSubjects = await prisma.academicSubject.deleteMany();
  console.log(`- AcademicSubject eliminados: ${deletedAcademicSubjects.count}`);

  // 2. Limpiar usuarios de prueba (todos menos pablodominguez0226@gmail.com)
  console.log('2. Limpiando usuarios de prueba...');
  const deletedTestUsers = await prisma.user.deleteMany({
    where: {
      email: {
        not: 'pablodominguez0226@gmail.com',
      },
    },
  });
  console.log(`- Usuarios de prueba eliminados: ${deletedTestUsers.count}`);

  // 3. Resetear la cuenta principal (pablodominguez0226@gmail.com)
  console.log('3. Reseteando cuenta principal pablodominguez0226@gmail.com...');
  const salt = await bcrypt.genSalt(10);
  const resetPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';
  const passwordHash = await bcrypt.hash(resetPassword, salt);

  const mainUser = await prisma.user.upsert({
    where: { email: 'pablodominguez0226@gmail.com' },
    update: {
      name: 'Pablo Dominguez',
      passwordHash,
      role: Role.ADMIN,
      plan: PlanTier.PRO,
      telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
      hasCompletedOnboarding: false,
      workDescription: null,
      hobbies: null,
      profileContext: null,
      enabledModules: '[]',
      freeAiGenerationsUsed: 0,
    },
    create: {
      email: 'pablodominguez0226@gmail.com',
      name: 'Pablo Dominguez',
      passwordHash,
      role: Role.ADMIN,
      plan: PlanTier.PRO,
      telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
      hasCompletedOnboarding: false,
      workDescription: null,
      hobbies: null,
      profileContext: null,
      enabledModules: '[]',
      freeAiGenerationsUsed: 0,
    },
  });

  console.log('Cuenta principal configurada:', {
    id: mainUser.id,
    email: mainUser.email,
    name: mainUser.name,
    role: mainUser.role,
    plan: mainUser.plan,
    telegramChatId: mainUser.telegramChatId,
    hasCompletedOnboarding: mainUser.hasCompletedOnboarding,
    enabledModules: mainUser.enabledModules,
  });

  console.log('--- RESET DE BASE DE DATOS COMPLETADO CON ÉXITO ---');
}

main()
  .catch((e) => {
    console.error('Error durante el reset:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
