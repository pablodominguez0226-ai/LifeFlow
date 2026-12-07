import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('--- PREPARANDO COLUMNAS Y DEDUPLICANDO PARA ÍNDICES ÚNICOS ---');

  // 1. Agregar columnas a PlannedSlot si no existen
  console.log('1. Verificando columnas en PlannedSlot...');
  await prisma.$executeRawUnsafe(`ALTER TABLE "PlannedSlot" ADD COLUMN IF NOT EXISTS "dayOfWeek" INTEGER;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "PlannedSlot" ADD COLUMN IF NOT EXISTS "startTime" TEXT;`);

  // 2. Poblar dayOfWeek y startTime a partir de start en PlannedSlot
  console.log('2. Poblando dayOfWeek y startTime en PlannedSlot...');
  await prisma.$executeRawUnsafe(`
    UPDATE "PlannedSlot"
    SET "dayOfWeek" = EXTRACT(DOW FROM "start")::INTEGER,
        "startTime" = TO_CHAR("start", 'HH24:MI')
    WHERE "dayOfWeek" IS NULL OR "startTime" IS NULL;
  `);

  // 3. Deduplicar PlannedSlot compartiendo (userId, dayOfWeek, startTime)
  console.log('3. Deduplicando PlannedSlot...');
  const deletedSlots = await prisma.$executeRawUnsafe(`
    DELETE FROM "PlannedSlot"
    WHERE id IN (
      SELECT id FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "userId", "dayOfWeek", "startTime"
                 ORDER BY "id"
               ) as rn
        FROM "PlannedSlot"
        WHERE "dayOfWeek" IS NOT NULL AND "startTime" IS NOT NULL
      ) t
      WHERE t.rn > 1
    );
  `);
  console.log(`PlannedSlots duplicados eliminados: ${deletedSlots}`);

  // 4. Deduplicar FixedRoutine compartiendo (userId, dayOfWeek, startTime)
  console.log('4. Deduplicando FixedRoutine...');
  const deletedRoutines = await prisma.$executeRawUnsafe(`
    DELETE FROM "FixedRoutine"
    WHERE id IN (
      SELECT id FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "userId", "dayOfWeek", "startTime"
                 ORDER BY "id"
               ) as rn
        FROM "FixedRoutine"
      ) t
      WHERE t.rn > 1
    );
  `);
  console.log(`FixedRoutines duplicadas eliminadas: ${deletedRoutines}`);

  console.log('--- PREPARACIÓN COMPLETADA CON ÉXITO ---');
}

main()
  .catch((err) => {
    console.error('Error en prepare_unique_indexes:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
