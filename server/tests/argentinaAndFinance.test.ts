import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getArgentinaParts,
  getArgentinaDateStr,
  getArgentinaWeekMondayStr,
  getArgentinaDiffDays,
  extractCalendarDateStr,
  normalizeCalendarDateForStorage,
  buildArgentinaDateTime,
} from '../src/utils/argentinaDate';
import { serializeBookWithArgentinaDailyProgress } from '../src/controllers/books.controller';

const mockPrisma = vi.hoisted(() => ({
  walletAsset: {
    findMany: vi.fn(),
  },
  propAccount: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  tradeLog: {
    findMany: vi.fn(),
    create: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  exam: {
    findMany: vi.fn(),
  },
  fixedRoutine: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn(async (arg: any) => {
    if (typeof arg === 'function') {
      return arg(mockPrisma);
    }
    return Promise.all(arg);
  }),
}));

vi.mock('../src/db', () => ({
  prisma: mockPrisma,
}));

import { FinanceController } from '../src/controllers/finance.controller';
import { PortfolioController } from '../src/controllers/portfolio.controller';
import { generateSundayRitualReminderText } from '../src/services/telegram.service';

describe('Argentina UTC-3 Normalization & Exam Countdowns', () => {
  it('keeps calendar date in ART between 21:00 and 23:59 (when UTC already crossed midnight)', () => {
    // 2026-11-23T01:56:00Z = Sunday 2026-11-22 22:56 ART
    const sundayNightArt = new Date('2026-11-23T01:56:00.000Z');
    const parts = getArgentinaParts(sundayNightArt);
    expect(parts.dateStr).toBe('2026-11-22');
    expect(parts.dayOfWeek).toBe(0); // Domingo
    expect(parts.hour).toBe(22);
    expect(parts.minute).toBe(56);

    // 2026-11-23T02:59:59Z = Sunday 2026-11-22 23:59 ART
    expect(getArgentinaDateStr(new Date('2026-11-23T02:59:59.000Z'))).toBe('2026-11-22');

    // 2026-11-23T03:00:00Z = Monday 2026-11-23 00:00 ART
    const mondayMidnightArt = new Date('2026-11-23T03:00:00.000Z');
    expect(getArgentinaDateStr(mondayMidnightArt)).toBe('2026-11-23');
    expect(getArgentinaParts(mondayMidnightArt).dayOfWeek).toBe(1);
  });

  it('computes exact exam countdowns matching real date in ART without hardcoded 36-day offsets', () => {
    // Reference: Sunday 2026-11-22 22:56 ART
    const todayRef = new Date('2026-11-23T01:56:00.000Z');

    // Legacy @db.Date format (00:00:00Z) for Dec 10, 2026 => 18 days from Nov 22
    expect(getArgentinaDiffDays('2026-12-10T00:00:00.000Z', todayRef)).toBe(18);

    // Noon UTC normalized storage (12:00:00Z) for Nov 22 => 0 ("Hoy")
    expect(getArgentinaDiffDays('2026-11-22T12:00:00.000Z', todayRef)).toBe(0);

    // Next day => 1 ("Mañana")
    expect(getArgentinaDiffDays('2026-11-23T12:00:00.000Z', todayRef)).toBe(1);

    // Past exam => negative (< 0 => "Finalizado")
    expect(getArgentinaDiffDays('2026-11-20T00:00:00.000Z', todayRef)).toBe(-2);

    // normalizeCalendarDateForStorage preserves calendar day cleanly across UTC/ART
    const stored = normalizeCalendarDateForStorage('2026-12-10');
    expect(extractCalendarDateStr(stored)).toBe('2026-12-10');
  });

  it('computes week Monday correctly for Sunday Ritual incoming week', () => {
    const sundayNightArt = new Date('2026-11-23T01:56:00.000Z'); // Sun Nov 22 22:56 ART
    expect(getArgentinaWeekMondayStr(sundayNightArt, false)).toBe('2026-11-16');
    expect(getArgentinaWeekMondayStr(sundayNightArt, true)).toBe('2026-11-23');

    const slotMorningStart = buildArgentinaDateTime('2026-11-23', '08:30');
    // 08:30 ART = 11:30 UTC
    expect(slotMorningStart.toISOString()).toBe('2026-11-23T11:30:00.000Z');
  });
});

describe('Books Daily Progress UTC-3 Normalization', () => {
  it('retains pagesReadToday at 22:30 ART and resets once past midnight ART', () => {
    const book = {
      id: 'b-1',
      title: 'The Intelligent Investor',
      lastProgressDate: new Date('2026-11-22T00:00:00.000Z'),
      pagesReadToday: 24,
    };

    const at2230Art = new Date('2026-11-23T01:30:00.000Z'); // still 2026-11-22 in ART
    expect(serializeBookWithArgentinaDailyProgress(book, at2230Art).pagesReadToday).toBe(24);

    const at0005NextDayArt = new Date('2026-11-23T03:05:00.000Z'); // 2026-11-23 in ART
    expect(serializeBookWithArgentinaDailyProgress(book, at0005NextDayArt).pagesReadToday).toBe(0);
  });
});

describe('FinanceController Quant Metrics & Sunday Ritual Reminder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calculates portfolio liquidity breakdown, prop payouts, quant KPIs, setup & mistake insights', async () => {
    mockPrisma.walletAsset.findMany.mockResolvedValue([
      { id: 'a1', assetType: 'CRYPTO', usdValue: 4000, isInvested: true },
      { id: 'a2', assetType: 'BANK', usdValue: 1500, isInvested: false },
      { id: 'a3', assetType: 'WALLET', usdValue: 500, isInvested: false },
    ]);

    mockPrisma.propAccount.findMany.mockResolvedValue([
      {
        id: 'p1',
        firmName: 'FTMO',
        accountSize: 50000,
        currentBalance: 52500,
        phase: 'FUNDED',
        profitTarget: 5000,
        maxDrawdown: 5000,
        nextPayoutDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      },
      {
        id: 'p2',
        firmName: 'OldFirm',
        accountSize: 25000,
        currentBalance: 22500,
        phase: 'BREACHED',
        profitTarget: null,
        maxDrawdown: 2500,
        nextPayoutDate: null,
      },
    ]);

    mockPrisma.tradeLog.findMany.mockResolvedValue([
      // Sorted desc by date (most recent first)
      {
        id: 't3',
        date: new Date('2026-11-22T14:00:00Z'),
        pair: 'NQ',
        direction: 'LONG',
        accountSource: 'FTMO 50k',
        entryPrice: 20500,
        pnlUsd: -200,
        rMultiple: -1.0,
        setupTag: 'Breakout',
        mistakeTag: 'FOMO',
      },
      {
        id: 't2',
        date: new Date('2026-11-21T14:00:00Z'),
        pair: 'XAU/USD',
        direction: 'SHORT',
        accountSource: 'FTMO 50k',
        entryPrice: 2650,
        pnlUsd: 600,
        rMultiple: 3.0,
        setupTag: 'Liquidity Sweep',
        mistakeTag: 'Ninguno',
      },
      {
        id: 't1',
        date: new Date('2026-11-20T14:00:00Z'),
        pair: 'NQ',
        direction: 'LONG',
        accountSource: 'FTMO 50k',
        entryPrice: 20300,
        pnlUsd: 400,
        rMultiple: 2.0,
        setupTag: 'Liquidity Sweep',
        mistakeTag: 'Ninguno',
      },
    ]);

    const req = { userId: 'u-test' } as any;
    const jsonMock = vi.fn();
    const res = { json: jsonMock, status: vi.fn().mockReturnThis() } as any;

    await FinanceController.getOverview(req, res);

    expect(jsonMock).toHaveBeenCalledTimes(1);
    const payload = jsonMock.mock.calls[0][0];

    expect(payload.portfolio.totalNetWorthUsd).toBe(6000);
    expect(payload.portfolio.availableLiquidityUsd).toBe(2000);
    expect(payload.portfolio.investedCapitalUsd).toBe(4000);
    expect(payload.portfolio.byAssetType.CRYPTO).toBe(4000);

    expect(payload.propSummary.activeCount).toBe(1);
    expect(payload.propSummary.totalFundingUsd).toBe(50000);
    expect(payload.propSummary.totalPnlUsd).toBe(2500);
    expect(payload.propSummary.nextPayout?.firmName).toBe('FTMO');

    const tm = payload.tradingMetrics;
    expect(tm.totalTrades).toBe(3);
    expect(tm.winsCount).toBe(2);
    expect(tm.lossesCount).toBe(1);
    expect(tm.netPnlUsd).toBe(800);
    expect(tm.winRate).toBe(66.7);
    expect(tm.profitFactor).toBe(5);
    expect(tm.avgRMultiple).toBe(1.33);
    expect(tm.disciplineScore).toBe(66.7);
    expect(tm.bestSetup?.setupTag).toBe('Liquidity Sweep');
    expect(tm.topMistake?.mistakeTag).toBe('FOMO');
    expect(tm.topMistake?.netPnlUsd).toBe(-200);
    expect(tm.equityCurve.map((pt: any) => pt.cumPnlUsd)).toEqual([400, 1000, 800]);
  });

  it('builds Sunday 22:00 Ritual reminder including persistent upcoming exams and planning URL', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ name: 'Pablo Dominguez' });
    mockPrisma.exam.findMany.mockResolvedValue([
      {
        id: 'ex-1',
        subject: 'AM2',
        type: 'FINAL',
        date: new Date('2026-12-10T00:00:00.000Z'),
      },
    ]);
    mockPrisma.fixedRoutine.findMany.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);

    const text = await generateSundayRitualReminderText('user-pablo');
    expect(text).toContain('Ritual Dominical');
    expect(text).toContain('Pablo');
    expect(text).toContain('AM2');
    expect(text).toContain('/calendario?ritual=domingo');
  });

  it('keeps real trading capital in realNetWorthUsd strictly separated from propFundedCapitalUsd', async () => {
    mockPrisma.walletAsset.findMany.mockResolvedValue([
      {
        id: 'w1',
        userId: 'u-test',
        name: 'Binance Earn',
        category: 'CRYPTO',
        currency: 'USDT',
        amount: 3000,
        usdValue: 3000,
        isInvested: true,
        apyPercent: 8,
        yieldType: 'STAKING',
      },
      {
        id: 'w2',
        userId: 'u-test',
        name: 'Banco Santander',
        category: 'BANK',
        currency: 'USD',
        amount: 1000,
        usdValue: 1000,
        isInvested: false,
        apyPercent: 0,
        yieldType: 'NONE',
      },
    ]);

    mockPrisma.propAccount.findMany.mockResolvedValue([
      {
        id: 'acc-real-1',
        userId: 'u-test',
        firmName: 'Binance Futuros',
        accountType: 'REAL',
        brokerOrPlatform: 'Binance Futuros',
        currency: 'USDT',
        initialDeposit: 2000,
        accountSize: 2000,
        currentBalance: 2500,
        phase: 'LIVE_REAL',
        profitTarget: 0,
        maxDrawdown: 0,
        isActive: true,
      },
      {
        id: 'acc-prop-1',
        userId: 'u-test',
        firmName: 'FTMO 50k',
        accountType: 'PROP_FIRM',
        brokerOrPlatform: 'FTMO',
        currency: 'USD',
        initialDeposit: null,
        accountSize: 50000,
        currentBalance: 51500,
        phase: 'FUNDED',
        profitTarget: 5000,
        maxDrawdown: 5000,
        isActive: true,
      },
    ]);

    mockPrisma.tradeLog.findMany.mockResolvedValue([]);

    const req = { userId: 'u-test', user: { id: 'u-test' } } as any;
    const jsonMock = vi.fn();
    const res = { json: jsonMock, status: vi.fn().mockReturnThis() } as any;

    await PortfolioController.getSummary(req, res);

    expect(jsonMock).toHaveBeenCalledTimes(1);
    const payload = jsonMock.mock.calls[0][0];

    expect(payload.realNetWorthUsd).toBe(6500);
    expect(payload.propFundedCapitalUsd).toBe(50000);
    expect(payload.realTradingRoi).toBeCloseTo(25, 2);
    expect(payload.yieldingAssetsUsd).toBe(3000);
    expect(payload.portfolio.realNetWorthUsd).toBe(6500);
    expect(payload.portfolio.avgYieldApy).toBeCloseTo(8, 2);
    expect(payload.realAccounts).toHaveLength(1);
    expect(payload.propFirmAccounts).toHaveLength(1);
  });

  it('creates a REAL trading account via PortfolioController.createPropAccount', async () => {
    mockPrisma.propAccount.create.mockImplementation(async ({ data }: any) => ({
      id: 'acc-real-new',
      ...data,
    }));

    const req = {
      userId: 'u-test',
      user: { id: 'u-test' },
      body: {
        accountType: 'REAL',
        firmName: 'Bybit Spot & Perps',
        brokerOrPlatform: 'Bybit',
        currency: 'USDT',
        initialDeposit: 1500,
        currentBalance: 1650,
      },
    } as any;
    const jsonMock = vi.fn();
    const statusMock = vi.fn().mockReturnValue({ json: jsonMock });
    const res = { json: jsonMock, status: statusMock } as any;

    await PortfolioController.createPropAccount(req, res);

    expect(mockPrisma.propAccount.create).toHaveBeenCalledTimes(1);
    const createArgs = mockPrisma.propAccount.create.mock.calls[0][0];
    expect(createArgs.data.accountType).toBe('REAL');
    expect(createArgs.data.brokerOrPlatform).toBe('Bybit');
    expect(createArgs.data.initialDeposit).toBe(1500);
    expect(createArgs.data.currentBalance).toBe(1650);
    expect(createArgs.data.currency).toBe('USDT');
  });

  it('links TradeLog to accountId and syncs account balance when requested', async () => {
    mockPrisma.propAccount.findFirst.mockResolvedValue({
      id: 'acc-real-1',
      userId: 'u-test',
      firmName: 'Binance Futuros',
      accountType: 'REAL',
      currentBalance: 2500,
    });
    mockPrisma.tradeLog.create.mockImplementation(async ({ data }: any) => ({
      id: 'trade-1',
      ...data,
    }));
    mockPrisma.propAccount.update.mockResolvedValue({
      id: 'acc-real-1',
      currentBalance: 2720,
    });

    const req = {
      userId: 'u-test',
      user: { id: 'u-test' },
      body: {
        date: '2026-11-23',
        pair: 'BTCUSDT',
        direction: 'LONG',
        accountId: 'acc-real-1',
        entryPrice: 95000,
        pnlUsd: 220,
        rMultiple: 2.2,
        syncAccountBalance: true,
      },
    } as any;
    const jsonMock = vi.fn();
    const statusMock = vi.fn().mockReturnValue({ json: jsonMock });
    const res = { json: jsonMock, status: statusMock } as any;

    await PortfolioController.createTrade(req, res);

    expect(statusMock).toHaveBeenCalledWith(201);
    expect(mockPrisma.tradeLog.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.tradeLog.create.mock.calls[0][0].data.accountId).toBe('acc-real-1');
    expect(mockPrisma.tradeLog.create.mock.calls[0][0].data.accountSource).toBe('[Real] Binance Futuros');
    expect(mockPrisma.propAccount.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.propAccount.update.mock.calls[0][0].data.currentBalance).toEqual({ increment: 220 });
  });
});
