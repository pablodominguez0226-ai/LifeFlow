import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Verificando usuario principal pablodominguez0226@gmail.com ===');
  const pablo = await prisma.user.findUnique({
    where: { email: 'pablodominguez0226@gmail.com' },
  });

  if (!pablo) {
    throw new Error('Usuario pablodominguez0226@gmail.com no encontrado en la base de datos.');
  }

  const pabloId = pablo.id;
  console.log(`Usuario principal encontrado. ID: ${pabloId}`);

  // Reasignar registros huérfanos o con IDs por defecto
  const models = [
    { name: 'HabitDefinition', client: prisma.habitDefinition },
    { name: 'HabitLog', client: prisma.habitLog },
    { name: 'Book', client: prisma.book },
    { name: 'ProjectTask', client: prisma.projectTask },
    { name: 'Exam', client: prisma.exam },
    { name: 'PlannedSlot', client: prisma.plannedSlot },
    { name: 'FixedRoutine', client: prisma.fixedRoutine },
  ] as const;

  for (const { name, client } of models) {
    const total = await (client as any).count();
    const ownedByPablo = await (client as any).count({ where: { userId: pabloId } });
    const orphans = await (client as any).count({
      where: {
        OR: [
          { userId: { not: pabloId } },
          { userId: '' },
        ],
      },
    });

    console.log(`[${name}] Total: ${total} | Pablo: ${ownedByPablo} | Huérfanos/Otros: ${orphans}`);

    // Si existen registros que no correspondan a usuarios válidos o quedaron huérfanos, reasignar a Pablo
    // Verificar si hay registros que pertenezcan a usuarios eliminados
    const allRecords = await (client as any).findMany({
      select: { id: true, userId: true },
    });

    for (const record of allRecords) {
      if (!record.userId) {
        await (client as any).update({
          where: { id: record.id },
          data: { userId: pabloId },
        });
        console.log(`  -> Reasignado ${name} ID ${record.id} sin userId a Pablo`);
      }
    }
  }

  console.log('=== Verificación de modelos completada con éxito ===');
}

main()
  .catch((e) => {
    console.error('Error en reasignación:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
