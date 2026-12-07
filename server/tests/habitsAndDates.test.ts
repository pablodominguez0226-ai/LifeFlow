import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getArgentinaDateString } from '../src/utils/date.util';

const mockPrisma = vi.hoisted(() => {
  const tx = {
    habitLog: { deleteMany: vi.fn() },
    habitDefinition: { delete: vi.fn() },
    fixedRoutine: { deleteMany: vi.fn() },
  };
  return {
    __tx: tx,
    $transaction: vi.fn(async (cb: any) => cb(tx)),
    habitDefinition: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    habitLog: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    fixedRoutine: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    book: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
  };
});

vi.mock('../src/db', () => ({
  prisma: mockPrisma,
}));

import { HabitsController, computeHabitStreakFromLogs } from '../src/controllers/habits.controller';
import { BooksController } from '../src/controllers/books.controller';

function makeRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

describe('Argentina Date Util (America/Argentina/Mendoza UTC-3)', () => {
  it('returns current Argentina date between 21:00 and 23:59 ART (00:00-02:59 UTC)', () => {
    // 2026-11-24T01:30:00Z = 2026-11-23 22:30 ART
    expect(getArgentinaDateString(new Date('2026-11-24T01:30:00.000Z'))).toBe('2026-11-23');
    // 2026-11-24T02:59:59Z = 2026-11-23 23:59 ART
    expect(getArgentinaDateString(new Date('2026-11-24T02:59:59.000Z'))).toBe('2026-11-23');
    // 2026-11-24T03:00:00Z = 2026-11-24 00:00 ART
    expect(getArgentinaDateString(new Date('2026-11-24T03:00:00.000Z'))).toBe('2026-11-24');
  });
});

describe('HabitsController CRUD, Ownership & Streak (UTC-3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes streak accurately ignoring non-target days and preserving frozen days', () => {
    // Today: Monday 2026-11-23; WEEKDAYS [1,2,3,4,5]; completed Fri Nov 20 and Thu Nov 19, today pending
    const logMap = new Map<string, { completed: boolean; isFrozen: boolean }>([
      ['2026-11-20', { completed: true, isFrozen: false }],
      ['2026-11-19', { completed: true, isFrozen: false }],
    ]);
    expect(computeHabitStreakFromLogs([1, 2, 3, 4, 5], logMap, '2026-11-23')).toBe(2);

    // If today is also completed -> 3
    logMap.set('2026-11-23', { completed: true, isFrozen: false });
    expect(computeHabitStreakFromLogs([1, 2, 3, 4, 5], logMap, '2026-11-23')).toBe(3);

    // Frozen day in between does not reset streak
    logMap.set('2026-11-18', { completed: false, isFrozen: true });
    logMap.set('2026-11-17', { completed: true, isFrozen: false });
    expect(computeHabitStreakFromLogs([1, 2, 3, 4, 5], logMap, '2026-11-23')).toBe(4);
  });

  it('listHabits filters by userId and returns completedToday, last7Days and currentStreak', async () => {
    const todayStr = getArgentinaDateString(new Date());
    mockPrisma.habitDefinition.findMany.mockResolvedValue([
      {
        id: 'h1',
        userId: 'user-a',
        key: 'leer_30_min',
        name: 'Leer 30 min',
        category: 'READING',
        frequency: 'DAILY',
        targetDays: [0, 1, 2, 3, 4, 5, 6],
        preferredTime: '22:00',
        durationMinutes: 30,
        streakDays: 1,
        createdAt: new Date(),
      },
    ]);
    mockPrisma.habitLog.findMany.mockResolvedValue([
      {
        id: 'l1',
        userId: 'user-a',
        habitKey: 'leer_30_min',
        date: new Date(`${todayStr}T00:00:00.000Z`),
        completed: true,
        isFrozen: false,
      },
    ]);
    mockPrisma.fixedRoutine.findMany.mockResolvedValue([{ title: 'Leer 30 min' }]);

    const req: any = { userId: 'user-a', user: { id: 'user-a' } };
    const res = makeRes();
    await HabitsController.listHabits(req, res);

    expect(mockPrisma.habitDefinition.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-a' },
      orderBy: { createdAt: 'asc' },
    });
    expect(res.status).toHaveBeenCalledWith(200);
    const payload = res.json.mock.calls[0][0];
    expect(payload).toHaveLength(1);
    expect(payload[0].completedToday).toBe(true);
    expect(payload[0].currentStreak).toBe(1);
    expect(payload[0].last7Days).toHaveLength(7);
    expect(payload[0].hasFixedRoutine).toBe(true);
  });

  it('createHabit rejects empty names and duplicate names per userId, and creates with parsed targetDays', async () => {
    const reqEmpty: any = { userId: 'user-a', body: { name: '   ' } };
    const resEmpty = makeRes();
    await HabitsController.createHabit(reqEmpty, resEmpty);
    expect(resEmpty.status).toHaveBeenCalledWith(400);

    mockPrisma.habitDefinition.findFirst.mockResolvedValueOnce({ id: 'h1', name: 'Meditar' });
    const reqDup: any = { userId: 'user-a', body: { name: 'meditar' } };
    const resDup = makeRes();
    await HabitsController.createHabit(reqDup, resDup);
    expect(resDup.status).toHaveBeenCalledWith(409);

    mockPrisma.habitDefinition.findFirst.mockResolvedValueOnce(null);
    mockPrisma.habitDefinition.create.mockResolvedValue({
      id: 'h2',
      userId: 'user-a',
      key: 'meditar_123',
      name: 'Meditar',
      category: 'PERSONAL',
      frequency: 'CUSTOM',
      targetDays: [1, 3, 5],
      preferredTime: '08:00',
      durationMinutes: 15,
      streakDays: 0,
      createdAt: new Date(),
    });
    mockPrisma.fixedRoutine.findMany.mockResolvedValue([]);

    const reqOk: any = {
      userId: 'user-a',
      body: {
        name: 'Meditar',
        category: 'Hábito General',
        frequency: 'CUSTOM',
        targetDays: '[1, 3, 5]',
        preferredTime: '08:00',
        durationMinutes: 15,
      },
    };
    const resOk = makeRes();
    await HabitsController.createHabit(reqOk, resOk);
    expect(resOk.status).toHaveBeenCalledWith(201);
    expect(mockPrisma.habitDefinition.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-a',
        name: 'Meditar',
        category: 'PERSONAL',
        frequency: 'CUSTOM',
        targetDays: [1, 3, 5],
        preferredTime: '08:00',
        durationMinutes: 15,
      }),
    });
  });

  it('updateHabit enforces ownership and updates habit cleanly', async () => {
    mockPrisma.habitDefinition.findFirst.mockResolvedValueOnce(null);
    const resNotFound = makeRes();
    await HabitsController.updateHabit(
      { userId: 'user-b', params: { id: 'h1' }, body: { name: 'Nuevo' } } as any,
      resNotFound
    );
    expect(resNotFound.status).toHaveBeenCalledWith(404);

    mockPrisma.habitDefinition.findFirst
      .mockResolvedValueOnce({
        id: 'h1',
        userId: 'user-a',
        key: 'meditar_1',
        name: 'Meditar',
        category: 'PERSONAL',
        frequency: 'DAILY',
        targetDays: [0, 1, 2, 3, 4, 5, 6],
        preferredTime: null,
        durationMinutes: 0,
      })
      .mockResolvedValueOnce(null); // no duplicate

    const updatedHabit = {
      id: 'h1',
      userId: 'user-a',
      key: 'meditar_1',
      name: 'Meditar 20m',
      category: 'PERSONAL',
      frequency: 'WEEKDAYS',
      targetDays: [1, 2, 3, 4, 5],
      preferredTime: '07:30',
      durationMinutes: 20,
      streakDays: 0,
      createdAt: new Date(),
    };
    mockPrisma.habitDefinition.update.mockResolvedValue(updatedHabit);
    mockPrisma.habitDefinition.findMany.mockResolvedValue([updatedHabit]);
    mockPrisma.habitDefinition.findUnique.mockResolvedValue(updatedHabit);
    mockPrisma.habitLog.findMany.mockResolvedValue([]);
    mockPrisma.fixedRoutine.findMany.mockResolvedValue([]);

    const resOk = makeRes();
    await HabitsController.updateHabit(
      {
        userId: 'user-a',
        params: { id: 'h1' },
        body: { name: 'Meditar 20m', frequency: 'WEEKDAYS', preferredTime: '07:30', durationMinutes: 20 },
      } as any,
      resOk
    );
    expect(resOk.status).toHaveBeenCalledWith(200);
    expect(resOk.json.mock.calls[0][0].name).toBe('Meditar 20m');
    expect(resOk.json.mock.calls[0][0].targetDays).toEqual([1, 2, 3, 4, 5]);
  });

  it('deleteHabit runs inside $transaction and removes FixedRoutine when removeFromPlanner=true', async () => {
    mockPrisma.habitDefinition.findFirst.mockResolvedValue({
      id: 'h1',
      userId: 'user-a',
      key: 'gym_1',
      name: 'Entrenar',
    });
    mockPrisma.__tx.habitLog.deleteMany.mockResolvedValue({ count: 3 });
    mockPrisma.__tx.habitDefinition.delete.mockResolvedValue({ id: 'h1' });
    mockPrisma.__tx.fixedRoutine.deleteMany.mockResolvedValue({ count: 2 });

    const req: any = {
      userId: 'user-a',
      params: { id: 'h1' },
      query: { removeFromPlanner: 'true' },
    };
    const res = makeRes();
    await HabitsController.deleteHabit(req, res);

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockPrisma.__tx.habitLog.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-a', habitKey: 'gym_1' },
    });
    expect(mockPrisma.__tx.habitDefinition.delete).toHaveBeenCalledWith({
      where: { id: 'h1' },
    });
    expect(mockPrisma.__tx.fixedRoutine.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-a', title: { equals: 'Entrenar', mode: 'insensitive' } },
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0]).toEqual({
      success: true,
      deletedId: 'h1',
      deletedLogsCount: 3,
      removedRoutinesCount: 2,
    });
  });

  it('toggleHabitById upserts log for Argentina today without creating duplicates', async () => {
    mockPrisma.habitDefinition.findFirst.mockResolvedValue({
      id: 'h1',
      userId: 'user-a',
      key: 'agua_1',
      name: 'Agua',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
    });
    mockPrisma.habitLog.findUnique.mockResolvedValue(null);
    mockPrisma.habitLog.upsert.mockResolvedValue({ completed: true });
    mockPrisma.habitDefinition.findMany.mockResolvedValue([]);
    mockPrisma.habitDefinition.findUnique.mockResolvedValue({ streakDays: 1 });

    const req: any = { userId: 'user-a', params: { id: 'h1' }, body: {} };
    const res = makeRes();
    await HabitsController.toggleHabitById(req, res);

    expect(mockPrisma.habitLog.upsert).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      success: true,
      habitId: 'h1',
      completed: true,
      date: getArgentinaDateString(new Date()),
    });
  });
});

describe('BooksController.updateBook clamping with totalPages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clamps currentPage against the new totalPages when both are updated together', async () => {
    mockPrisma.book.findFirst.mockResolvedValue({
      id: 'b1',
      userId: 'user-a',
      title: 'Old',
      author: 'Author',
      totalPages: 200,
      currentPage: 100,
      pagesReadToday: 10,
      lastProgressDate: new Date(`${getArgentinaDateString(new Date())}T00:00:00.000Z`),
      status: 'READING',
    });
    mockPrisma.book.update.mockImplementation(async ({ data }: any) => ({
      id: 'b1',
      ...data,
    }));

    const req: any = {
      userId: 'user-a',
      user: { id: 'user-a', plan: 'FREE' },
      params: { id: 'b1' },
      body: { title: 'New Title', totalPages: 400, currentPage: 250 },
    };
    const res = makeRes();
    await BooksController.updateBook(req, res);

    expect(mockPrisma.book.update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: expect.objectContaining({
        title: 'New Title',
        totalPages: 400,
        currentPage: 250,
      }),
    });
  });
});
