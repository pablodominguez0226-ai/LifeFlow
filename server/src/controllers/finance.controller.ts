import { Response } from 'express';
import { prisma } from '../db';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import {
  getArgentinaDiffDays,
  normalizeCalendarDateForStorage,
  extractCalendarDateStr,
} from '../utils/argentinaDate';

const VALID_ASSET_TYPES = ['CRYPTO', 'BANK', 'WALLET', 'INVESTMENT'] as const;
const VALID_YIELD_TYPES = ['NONE', 'STAKING', 'FCI_RENDIMIENTO', 'FLEXIBLE'] as const;
const VALID_ACCOUNT_TYPES = ['REAL', 'PROP_FIRM'] as const;
const VALID_CURRENCIES = ['USD', 'USDT', 'ARS'] as const;
const VALID_PHASES = ['PHASE_1', 'PHASE_2', 'FUNDED', 'BREACHED', 'LIVE_REAL'] as const;
const VALID_DIRECTIONS = ['LONG', 'SHORT'] as const;

export class FinanceController {
  /**
   * GET /api/finance/overview  (alias: GET /api/portfolio/summary)
   * Retorna cartera completa (activos con rendimiento, cuentas reales de trading,
   * cuentas de fondeo prop y bitácora de trades) separando estrictamente capital real vs nocional fondeado.
   */
  public static async getOverview(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const [assets, propAccountsRaw, trades] = await Promise.all([
        prisma.walletAsset.findMany({
          where: { userId },
          orderBy: [{ usdValue: 'desc' }, { updatedAt: 'desc' }],
        }),
        prisma.propAccount.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.tradeLog.findMany({
          where: { userId },
          orderBy: { date: 'desc' },
        }),
      ]);

      // 1. Resumen de Cartera, Liquidez Ociosa y Capital Generando Rendimiento
      let assetsNetWorthUsd = 0;
      let availableLiquidityUsd = 0;
      let yieldingAssetsUsd = 0;
      let weightedApyNumerator = 0;
      let weightedApyDenominator = 0;
      const byAssetType: Record<string, number> = {
        CRYPTO: 0,
        BANK: 0,
        WALLET: 0,
        INVESTMENT: 0,
      };

      for (const a of assets) {
        const val = Number(a.usdValue) || 0;
        const apy = typeof a.apyPercent === 'number' && !isNaN(a.apyPercent) ? a.apyPercent : 0;
        const yType = (a.yieldType || 'NONE').toUpperCase();
        const isYielding = Boolean(a.isInvested) || apy > 0 || (yType !== 'NONE' && yType !== '');

        assetsNetWorthUsd += val;
        if (isYielding) {
          yieldingAssetsUsd += val;
        } else {
          availableLiquidityUsd += val;
        }

        if (apy > 0 && val > 0) {
          weightedApyNumerator += val * apy;
          weightedApyDenominator += val;
        }

        const key = VALID_ASSET_TYPES.includes(a.assetType as any) ? a.assetType : 'WALLET';
        byAssetType[key] = (byAssetType[key] || 0) + val;
      }

      const avgYieldApy =
        weightedApyDenominator > 0
          ? Number((weightedApyNumerator / weightedApyDenominator).toFixed(2))
          : 0;

      // 2. Cuentas de Trading: Separación estricta REAL (capital propio) vs PROP_FIRM (nocional fondeado)
      const now = new Date();

      const tradeStatsByAccountId = new Map<string, { count: number; netPnlUsd: number; wins: number }>();
      for (const t of trades) {
        if (!t.accountId) continue;
        const cur = tradeStatsByAccountId.get(t.accountId) || { count: 0, netPnlUsd: 0, wins: 0 };
        cur.count += 1;
        cur.netPnlUsd += Number(t.pnlUsd) || 0;
        if (t.pnlUsd > 0) cur.wins += 1;
        tradeStatsByAccountId.set(t.accountId, cur);
      }

      const allTradingAccounts = propAccountsRaw.map((p) => {
        const accountType = p.accountType === 'REAL' ? 'REAL' : 'PROP_FIRM';
        const baseCapital =
          accountType === 'REAL' && p.initialDeposit != null && p.initialDeposit > 0
            ? p.initialDeposit
            : p.accountSize;
        const daysUntilPayout = p.nextPayoutDate ? getArgentinaDiffDays(p.nextPayoutDate, now) : null;
        const pnlUsd = Number((p.currentBalance - baseCapital).toFixed(2));
        const roiPct = baseCapital > 0 ? Number(((pnlUsd / baseCapital) * 100).toFixed(2)) : 0;

        const progressToTargetPct =
          accountType === 'PROP_FIRM' && p.profitTarget && p.profitTarget > 0
            ? Number(Math.min(100, Math.max(0, (pnlUsd / p.profitTarget) * 100)).toFixed(1))
            : null;
        const drawdownUsedUsd = Math.max(0, p.accountSize - p.currentBalance);
        const drawdownRemainingUsd =
          accountType === 'PROP_FIRM' && p.maxDrawdown && p.maxDrawdown > 0
            ? Number((p.maxDrawdown - drawdownUsedUsd).toFixed(2))
            : null;

        const accTrades = tradeStatsByAccountId.get(p.id);

        return {
          ...p,
          accountType,
          currency: p.currency || 'USD',
          brokerOrPlatform: p.brokerOrPlatform || p.firmName,
          initialDeposit: p.initialDeposit ?? (accountType === 'REAL' ? p.accountSize : null),
          nextPayoutDateStr: p.nextPayoutDate ? extractCalendarDateStr(p.nextPayoutDate) : null,
          daysUntilPayout,
          pnlUsd,
          pnlPct: roiPct,
          roiPct,
          progressToTargetPct,
          drawdownRemainingUsd,
          tradesCount: accTrades?.count ?? 0,
          tradesNetPnlUsd: Number((accTrades?.netPnlUsd ?? 0).toFixed(2)),
        };
      });

      const realAccounts = allTradingAccounts.filter((a) => a.accountType === 'REAL');
      const propFirmAccounts = allTradingAccounts.filter((a) => a.accountType !== 'REAL');

      const activeRealAccounts = realAccounts.filter((a) => a.phase !== 'BREACHED');
      const realTradingCapitalUsd = Number(
        activeRealAccounts.reduce((acc, a) => acc + (Number(a.currentBalance) || 0), 0).toFixed(2)
      );
      const realTradingInitialDepositUsd = Number(
        activeRealAccounts
          .reduce((acc, a) => acc + (Number(a.initialDeposit ?? a.accountSize) || 0), 0)
          .toFixed(2)
      );
      const realTradingPnlUsd = Number((realTradingCapitalUsd - realTradingInitialDepositUsd).toFixed(2));
      const realTradingRoi =
        realTradingInitialDepositUsd > 0
          ? Number(((realTradingPnlUsd / realTradingInitialDepositUsd) * 100).toFixed(2))
          : 0;

      // Patrimonio Real Total = Activos de Billeteras/Bancos/Cripto + Saldo en Cuentas Reales de Trading
      // (NO incluye capital nocional de Prop Firms)
      const realNetWorthUsd = Number((assetsNetWorthUsd + realTradingCapitalUsd).toFixed(2));

      const activePropFirms = propFirmAccounts.filter((p) => p.phase !== 'BREACHED');
      const propFundedCapitalUsd = Number(
        activePropFirms.reduce((acc, p) => acc + p.accountSize, 0).toFixed(2)
      );
      const totalPropEquityUsd = Number(
        activePropFirms.reduce((acc, p) => acc + p.currentBalance, 0).toFixed(2)
      );
      const totalPropPnlUsd = Number((totalPropEquityUsd - propFundedCapitalUsd).toFixed(2));

      const upcomingPayouts = activePropFirms
        .filter((p) => p.nextPayoutDate && p.daysUntilPayout !== null && p.daysUntilPayout >= 0)
        .sort((a, b) => (a.daysUntilPayout ?? 9999) - (b.daysUntilPayout ?? 9999));

      // 3. Métricas Quant de Bitácora & Mejora Continua
      const totalTrades = trades.length;
      const wins = trades.filter((t) => t.pnlUsd > 0);
      const losses = trades.filter((t) => t.pnlUsd < 0);
      const breakevens = trades.filter((t) => t.pnlUsd === 0);

      const grossProfitUsd = wins.reduce((acc, t) => acc + t.pnlUsd, 0);
      const grossLossUsd = Math.abs(losses.reduce((acc, t) => acc + t.pnlUsd, 0));
      const netPnlUsd = Number(trades.reduce((acc, t) => acc + t.pnlUsd, 0).toFixed(2));
      const winRate = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;
      const profitFactor =
        grossLossUsd > 0
          ? Number((grossProfitUsd / grossLossUsd).toFixed(2))
          : grossProfitUsd > 0
          ? 99.9
          : 0;

      const rTrades = trades.filter((t) => typeof t.rMultiple === 'number' && !isNaN(t.rMultiple));
      const avgRMultiple =
        rTrades.length > 0
          ? Number((rTrades.reduce((acc, t) => acc + (t.rMultiple || 0), 0) / rTrades.length).toFixed(2))
          : 0;

      const expectancyUsd = totalTrades > 0 ? Number((netPnlUsd / totalTrades).toFixed(2)) : 0;
      const avgWinUsd = wins.length > 0 ? Number((grossProfitUsd / wins.length).toFixed(2)) : 0;
      const avgLossUsd = losses.length > 0 ? Number((grossLossUsd / losses.length).toFixed(2)) : 0;

      const setupMap = new Map<
        string,
        { count: number; wins: number; netPnlUsd: number; rSum: number; rCount: number }
      >();
      const mistakeMap = new Map<string, { count: number; netPnlUsd: number }>();
      let disciplinedCount = 0;

      for (const t of trades) {
        const setup = t.setupTag?.trim() || 'Sin Setup';
        const sEntry = setupMap.get(setup) || { count: 0, wins: 0, netPnlUsd: 0, rSum: 0, rCount: 0 };
        sEntry.count++;
        if (t.pnlUsd > 0) sEntry.wins++;
        sEntry.netPnlUsd += t.pnlUsd;
        if (typeof t.rMultiple === 'number' && !isNaN(t.rMultiple)) {
          sEntry.rSum += t.rMultiple;
          sEntry.rCount++;
        }
        setupMap.set(setup, sEntry);

        const mistake = t.mistakeTag?.trim() || 'Ninguno';
        if (mistake.toLowerCase() === 'ninguno' || mistake === '') {
          disciplinedCount++;
        } else {
          const mEntry = mistakeMap.get(mistake) || { count: 0, netPnlUsd: 0 };
          mEntry.count++;
          mEntry.netPnlUsd += t.pnlUsd;
          mistakeMap.set(mistake, mEntry);
        }
      }

      const setupBreakdown = Array.from(setupMap.entries())
        .map(([setupTag, d]) => ({
          setupTag,
          count: d.count,
          wins: d.wins,
          winRate: d.count > 0 ? Number(((d.wins / d.count) * 100).toFixed(1)) : 0,
          netPnlUsd: Number(d.netPnlUsd.toFixed(2)),
          avgR: d.rCount > 0 ? Number((d.rSum / d.rCount).toFixed(2)) : null,
        }))
        .sort((a, b) => b.netPnlUsd - a.netPnlUsd);

      const mistakeBreakdown = Array.from(mistakeMap.entries())
        .map(([mistakeTag, d]) => ({
          mistakeTag,
          count: d.count,
          netPnlUsd: Number(d.netPnlUsd.toFixed(2)),
        }))
        .sort((a, b) => a.netPnlUsd - b.netPnlUsd || b.count - a.count);

      const bestSetup = setupBreakdown.length > 0 ? setupBreakdown[0] : null;
      const topMistake = mistakeBreakdown.length > 0 ? mistakeBreakdown[0] : null;
      const disciplineScore =
        totalTrades > 0 ? Number(((disciplinedCount / totalTrades) * 100).toFixed(1)) : 100;

      const chronologicalTrades = [...trades].reverse();
      let cumPnl = 0;
      const equityCurve = chronologicalTrades.map((t) => {
        cumPnl = Number((cumPnl + t.pnlUsd).toFixed(2));
        return {
          id: t.id,
          date: extractCalendarDateStr(t.date),
          pair: t.pair,
          pnlUsd: t.pnlUsd,
          cumPnlUsd: cumPnl,
        };
      });

      return res.json({
        realNetWorthUsd,
        propFundedCapitalUsd,
        realTradingRoi,
        yieldingAssetsUsd: Number(yieldingAssetsUsd.toFixed(2)),
        portfolio: {
          totalNetWorthUsd: realNetWorthUsd,
          realNetWorthUsd,
          assetsNetWorthUsd: Number(assetsNetWorthUsd.toFixed(2)),
          availableLiquidityUsd: Number(availableLiquidityUsd.toFixed(2)),
          investedCapitalUsd: Number(yieldingAssetsUsd.toFixed(2)),
          yieldingAssetsUsd: Number(yieldingAssetsUsd.toFixed(2)),
          avgYieldApy,
          realTradingCapitalUsd,
          realTradingInitialDepositUsd,
          realTradingPnlUsd,
          realTradingRoi,
          byAssetType,
        },
        realAccountsSummary: {
          count: realAccounts.length,
          activeCount: activeRealAccounts.length,
          totalBalanceUsd: realTradingCapitalUsd,
          totalInitialDepositUsd: realTradingInitialDepositUsd,
          totalPnlUsd: realTradingPnlUsd,
          roiPct: realTradingRoi,
        },
        propSummary: {
          activeCount: activePropFirms.length,
          totalFundingUsd: propFundedCapitalUsd,
          propFundedCapitalUsd,
          totalEquityUsd: totalPropEquityUsd,
          totalPnlUsd: totalPropPnlUsd,
          nextPayout: upcomingPayouts[0] || null,
          upcomingPayouts,
        },
        tradingMetrics: {
          totalTrades,
          winsCount: wins.length,
          lossesCount: losses.length,
          breakevensCount: breakevens.length,
          winRate,
          netPnlUsd,
          grossProfitUsd: Number(grossProfitUsd.toFixed(2)),
          grossLossUsd: Number(grossLossUsd.toFixed(2)),
          profitFactor,
          avgRMultiple,
          expectancyUsd,
          avgWinUsd,
          avgLossUsd,
          disciplineScore,
          bestSetup,
          topMistake,
          setupBreakdown,
          mistakeBreakdown,
          equityCurve,
        },
        assets,
        realAccounts,
        propFirmAccounts,
        propAccounts: allTradingAccounts,
        trades,
      });
    } catch (error: any) {
      console.error('Error in FinanceController.getOverview:', error);
      return res.status(500).json({ error: error.message || 'Error al cargar módulo financiero' });
    }
  }

  public static getSummary = FinanceController.getOverview;

  // ==================== WALLET ASSETS ====================

  public static async listAssets(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const assets = await prisma.walletAsset.findMany({
        where: { userId },
        orderBy: [{ usdValue: 'desc' }, { updatedAt: 'desc' }],
      });
      return res.json(assets);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async createAsset(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const {
        name,
        assetType,
        symbol,
        amount,
        usdValue,
        platform,
        isInvested,
        apyPercent,
        yieldType,
        apyOrNote,
      } = req.body || {};
      if (!name || !symbol || !platform) {
        return res.status(400).json({ error: 'Nombre, símbolo y plataforma son obligatorios' });
      }

      const normalizedType = VALID_ASSET_TYPES.includes(String(assetType).toUpperCase() as any)
        ? String(assetType).toUpperCase()
        : 'WALLET';

      const normalizedYieldType = VALID_YIELD_TYPES.includes(String(yieldType).toUpperCase() as any)
        ? String(yieldType).toUpperCase()
        : 'NONE';

      const parsedApy =
        apyPercent !== undefined && apyPercent !== null && apyPercent !== ''
          ? Math.max(0, Number(apyPercent))
          : null;

      const effectiveInvested =
        Boolean(isInvested) ||
        (parsedApy !== null && parsedApy > 0) ||
        normalizedYieldType !== 'NONE';

      const asset = await prisma.walletAsset.create({
        data: {
          userId,
          name: String(name).trim(),
          assetType: normalizedType,
          symbol: String(symbol).trim().toUpperCase(),
          amount: Number(amount) || 0,
          usdValue: Number(usdValue) || 0,
          platform: String(platform).trim(),
          isInvested: effectiveInvested,
          apyPercent: parsedApy,
          yieldType: normalizedYieldType,
          apyOrNote: apyOrNote ? String(apyOrNote).trim() : null,
        },
      });
      return res.status(201).json(asset);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async updateAsset(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.walletAsset.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Activo no encontrado' });

      const {
        name,
        assetType,
        symbol,
        amount,
        usdValue,
        platform,
        isInvested,
        apyPercent,
        yieldType,
        apyOrNote,
      } = req.body || {};
      const data: any = {};
      if (name !== undefined) data.name = String(name).trim();
      if (assetType !== undefined && VALID_ASSET_TYPES.includes(String(assetType).toUpperCase() as any)) {
        data.assetType = String(assetType).toUpperCase();
      }
      if (symbol !== undefined) data.symbol = String(symbol).trim().toUpperCase();
      if (amount !== undefined) data.amount = Number(amount);
      if (usdValue !== undefined) data.usdValue = Number(usdValue);
      if (platform !== undefined) data.platform = String(platform).trim();
      if (isInvested !== undefined) data.isInvested = Boolean(isInvested);
      if (apyPercent !== undefined) {
        data.apyPercent =
          apyPercent === null || apyPercent === '' ? null : Math.max(0, Number(apyPercent));
      }
      if (yieldType !== undefined) {
        data.yieldType = VALID_YIELD_TYPES.includes(String(yieldType).toUpperCase() as any)
          ? String(yieldType).toUpperCase()
          : 'NONE';
      }
      if (apyOrNote !== undefined) data.apyOrNote = apyOrNote ? String(apyOrNote).trim() : null;

      const updated = await prisma.walletAsset.update({ where: { id }, data });
      return res.json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async deleteAsset(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.walletAsset.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Activo no encontrado' });

      await prisma.walletAsset.delete({ where: { id } });
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== TRADING ACCOUNTS (REAL & PROP FIRM) ====================

  public static async listPropAccounts(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const accounts = await prisma.propAccount.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(accounts);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async createPropAccount(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const {
        accountType,
        firmName,
        brokerOrPlatform,
        initialDeposit,
        currency,
        accountSize,
        currentBalance,
        phase,
        profitTarget,
        maxDrawdown,
        nextPayoutDate,
        payoutNotes,
      } = req.body || {};

      const normalizedType = VALID_ACCOUNT_TYPES.includes(String(accountType).toUpperCase() as any)
        ? String(accountType).toUpperCase()
        : 'PROP_FIRM';

      const displayName =
        (typeof firmName === 'string' && firmName.trim()) ||
        (typeof brokerOrPlatform === 'string' && brokerOrPlatform.trim()) ||
        '';

      if (!displayName) {
        return res.status(400).json({
          error:
            normalizedType === 'REAL'
              ? 'El nombre o broker de la cuenta real es obligatorio'
              : 'Empresa de fondeo es obligatoria',
        });
      }

      const normalizedCurrency = VALID_CURRENCIES.includes(String(currency).toUpperCase() as any)
        ? String(currency).toUpperCase()
        : 'USD';

      const depositNum =
        initialDeposit !== undefined && initialDeposit !== '' && initialDeposit !== null
          ? Number(initialDeposit)
          : null;

      const sizeNum =
        accountSize !== undefined && accountSize !== '' && accountSize !== null
          ? Number(accountSize) || 0
          : depositNum ?? (Number(currentBalance) || 0);

      if (normalizedType === 'PROP_FIRM' && sizeNum <= 0) {
        return res.status(400).json({ error: 'El tamaño de la cuenta de fondeo debe ser mayor a 0' });
      }

      const balNum =
        currentBalance !== undefined && currentBalance !== '' && currentBalance !== null
          ? Number(currentBalance)
          : depositNum ?? sizeNum;

      const defaultPhase = normalizedType === 'REAL' ? 'LIVE_REAL' : 'PHASE_1';
      const normalizedPhase = VALID_PHASES.includes(String(phase).toUpperCase() as any)
        ? String(phase).toUpperCase()
        : defaultPhase;

      const account = await prisma.propAccount.create({
        data: {
          userId,
          accountType: normalizedType,
          firmName: displayName,
          brokerOrPlatform: brokerOrPlatform ? String(brokerOrPlatform).trim() : displayName,
          initialDeposit: depositNum !== null ? depositNum : normalizedType === 'REAL' ? sizeNum : null,
          currency: normalizedCurrency,
          accountSize: sizeNum,
          currentBalance: balNum,
          phase: normalizedPhase,
          profitTarget:
            profitTarget !== undefined && profitTarget !== '' && profitTarget !== null
              ? Number(profitTarget)
              : null,
          maxDrawdown:
            maxDrawdown !== undefined && maxDrawdown !== '' && maxDrawdown !== null
              ? Number(maxDrawdown)
              : null,
          nextPayoutDate: nextPayoutDate ? normalizeCalendarDateForStorage(nextPayoutDate) : null,
          payoutNotes: payoutNotes ? String(payoutNotes).trim() : null,
        },
      });
      return res.status(201).json(account);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async updatePropAccount(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.propAccount.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Cuenta de trading no encontrada' });

      const {
        accountType,
        firmName,
        brokerOrPlatform,
        initialDeposit,
        currency,
        accountSize,
        currentBalance,
        phase,
        profitTarget,
        maxDrawdown,
        nextPayoutDate,
        payoutNotes,
      } = req.body || {};

      const data: any = {};
      if (accountType !== undefined && VALID_ACCOUNT_TYPES.includes(String(accountType).toUpperCase() as any)) {
        data.accountType = String(accountType).toUpperCase();
      }
      if (firmName !== undefined) data.firmName = String(firmName).trim();
      if (brokerOrPlatform !== undefined) {
        data.brokerOrPlatform = brokerOrPlatform ? String(brokerOrPlatform).trim() : null;
      }
      if (initialDeposit !== undefined) {
        data.initialDeposit = initialDeposit === null || initialDeposit === '' ? null : Number(initialDeposit);
      }
      if (currency !== undefined && VALID_CURRENCIES.includes(String(currency).toUpperCase() as any)) {
        data.currency = String(currency).toUpperCase();
      }
      if (accountSize !== undefined) data.accountSize = Number(accountSize);
      if (currentBalance !== undefined) data.currentBalance = Number(currentBalance);
      if (phase !== undefined && VALID_PHASES.includes(String(phase).toUpperCase() as any)) {
        data.phase = String(phase).toUpperCase();
      }
      if (profitTarget !== undefined) {
        data.profitTarget = profitTarget === null || profitTarget === '' ? null : Number(profitTarget);
      }
      if (maxDrawdown !== undefined) {
        data.maxDrawdown = maxDrawdown === null || maxDrawdown === '' ? null : Number(maxDrawdown);
      }
      if (nextPayoutDate !== undefined) {
        data.nextPayoutDate = nextPayoutDate ? normalizeCalendarDateForStorage(nextPayoutDate) : null;
      }
      if (payoutNotes !== undefined) {
        data.payoutNotes = payoutNotes ? String(payoutNotes).trim() : null;
      }

      const updated = await prisma.propAccount.update({ where: { id }, data });
      return res.json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async deletePropAccount(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.propAccount.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Cuenta de trading no encontrada' });

      await prisma.propAccount.delete({ where: { id } });
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  // ==================== TRADE LOGS ====================

  public static async listTrades(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const trades = await prisma.tradeLog.findMany({
        where: { userId },
        orderBy: { date: 'desc' },
      });
      return res.json(trades);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async createTrade(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const {
        date,
        pair,
        direction,
        accountId,
        accountSource,
        entryPrice,
        stopLoss,
        takeProfit,
        pnlUsd,
        rMultiple,
        setupTag,
        mistakeTag,
        notes,
        syncAccountBalance,
      } = req.body || {};

      let resolvedAccountSource = accountSource ? String(accountSource).trim() : '';
      let validAccountId: string | null = null;

      if (accountId && typeof accountId === 'string' && accountId.trim()) {
        const linked = await prisma.propAccount.findFirst({
          where: { id: accountId.trim(), userId },
        });
        if (!linked) {
          return res.status(404).json({ error: 'Cuenta vinculada no encontrada' });
        }
        validAccountId = linked.id;
        if (!resolvedAccountSource) {
          resolvedAccountSource =
            linked.accountType === 'REAL'
              ? `[Real] ${linked.firmName}`
              : `[Fondeo] ${linked.firmName}`;
        }
      }

      if (!pair || !resolvedAccountSource || entryPrice === undefined || pnlUsd === undefined) {
        return res.status(400).json({ error: 'Par/Activo, cuenta, precio de entrada y PnL USD son obligatorios' });
      }

      const normalizedDir = VALID_DIRECTIONS.includes(String(direction).toUpperCase() as any)
        ? String(direction).toUpperCase()
        : 'LONG';
      const pnlNum = Number(pnlUsd) || 0;

      const trade = await prisma.$transaction(async (tx) => {
        const created = await tx.tradeLog.create({
          data: {
            userId,
            accountId: validAccountId,
            date: date ? normalizeCalendarDateForStorage(date) : new Date(),
            pair: String(pair).trim().toUpperCase(),
            direction: normalizedDir,
            accountSource: resolvedAccountSource,
            entryPrice: Number(entryPrice) || 0,
            stopLoss: stopLoss !== undefined && stopLoss !== '' && stopLoss !== null ? Number(stopLoss) : null,
            takeProfit: takeProfit !== undefined && takeProfit !== '' && takeProfit !== null ? Number(takeProfit) : null,
            pnlUsd: pnlNum,
            rMultiple: rMultiple !== undefined && rMultiple !== '' && rMultiple !== null ? Number(rMultiple) : null,
            setupTag: setupTag ? String(setupTag).trim() : null,
            mistakeTag: mistakeTag ? String(mistakeTag).trim() : 'Ninguno',
            notes: notes ? String(notes).trim() : null,
          },
        });

        if (syncAccountBalance && validAccountId && pnlNum !== 0) {
          await tx.propAccount.update({
            where: { id: validAccountId },
            data: { currentBalance: { increment: pnlNum } },
          });
        }

        return created;
      });

      return res.status(201).json(trade);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async updateTrade(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.tradeLog.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Trade no encontrado' });

      const {
        date,
        pair,
        direction,
        accountId,
        accountSource,
        entryPrice,
        stopLoss,
        takeProfit,
        pnlUsd,
        rMultiple,
        setupTag,
        mistakeTag,
        notes,
      } = req.body || {};

      const data: any = {};
      if (date !== undefined) data.date = normalizeCalendarDateForStorage(date);
      if (pair !== undefined) data.pair = String(pair).trim().toUpperCase();
      if (direction !== undefined && VALID_DIRECTIONS.includes(String(direction).toUpperCase() as any)) {
        data.direction = String(direction).toUpperCase();
      }
      if (accountId !== undefined) {
        if (!accountId) {
          data.accountId = null;
        } else {
          const linked = await prisma.propAccount.findFirst({
            where: { id: String(accountId), userId },
          });
          if (!linked) return res.status(404).json({ error: 'Cuenta vinculada no encontrada' });
          data.accountId = linked.id;
        }
      }
      if (accountSource !== undefined) data.accountSource = String(accountSource).trim();
      if (entryPrice !== undefined) data.entryPrice = Number(entryPrice);
      if (stopLoss !== undefined) data.stopLoss = stopLoss === null || stopLoss === '' ? null : Number(stopLoss);
      if (takeProfit !== undefined) data.takeProfit = takeProfit === null || takeProfit === '' ? null : Number(takeProfit);
      if (pnlUsd !== undefined) data.pnlUsd = Number(pnlUsd);
      if (rMultiple !== undefined) data.rMultiple = rMultiple === null || rMultiple === '' ? null : Number(rMultiple);
      if (setupTag !== undefined) data.setupTag = setupTag ? String(setupTag).trim() : null;
      if (mistakeTag !== undefined) data.mistakeTag = mistakeTag ? String(mistakeTag).trim() : 'Ninguno';
      if (notes !== undefined) data.notes = notes ? String(notes).trim() : null;

      const updated = await prisma.tradeLog.update({ where: { id }, data });
      return res.json(updated);
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async deleteTrade(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.tradeLog.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Trade no encontrado' });

      await prisma.tradeLog.delete({ where: { id } });
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
}
