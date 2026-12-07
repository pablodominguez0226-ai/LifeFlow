import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  TrendingUp,
  Award,
  BarChart3,
  Plus,
  Edit3,
  Trash2,
  X,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  Coins,
  Landmark,
  Layers,
  CheckCircle2,
  Filter,
  Percent,
  Briefcase,
} from 'lucide-react';
import {
  api,
  type FinanceOverview,
  type WalletAsset,
  type PropAccount,
  type TradeLog,
} from '../../api/client';
import {
  getArgentinaTodayStr,
  extractCalendarDateStr,
  formatExamCountdownLabel,
} from '../../utils/argentinaDate';

type ActiveTab = 'RESUMEN' | 'CARTERA' | 'CUENTAS' | 'TRADING';

const ASSET_TYPE_OPTIONS = [
  { value: 'CRYPTO', label: 'Cripto', badge: 'bg-amber-950/60 text-amber-300 border-amber-800/50' },
  { value: 'WALLET', label: 'Billetera Digital', badge: 'bg-sky-950/60 text-sky-300 border-sky-800/50' },
  { value: 'BANK', label: 'Banco / Caja', badge: 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50' },
  { value: 'INVESTMENT', label: 'Inversión / Broker', badge: 'bg-purple-950/60 text-purple-300 border-purple-800/50' },
];

const YIELD_TYPE_OPTIONS = [
  { value: 'NONE', label: 'Sin rendimiento (Liquidez ociosa)' },
  { value: 'STAKING', label: 'Staking / Earn Crypto' },
  { value: 'FCI_RENDIMIENTO', label: 'FCI / Cuenta Remunerada' },
  { value: 'FLEXIBLE', label: 'Rendimiento Flexible / Plazo' },
];

const PROP_PHASE_OPTIONS = [
  { value: 'PHASE_1', label: 'Fase 1', badge: 'bg-amber-950/60 text-amber-300 border-amber-800/50' },
  { value: 'PHASE_2', label: 'Fase 2', badge: 'bg-sky-950/60 text-sky-300 border-sky-800/50' },
  { value: 'FUNDED', label: 'Fondeada (Live)', badge: 'bg-violet-950/60 text-violet-300 border-violet-800/50' },
  { value: 'BREACHED', label: 'Quemada / Cerrada', badge: 'bg-rose-950/60 text-rose-300 border-rose-800/50' },
];

const BROKER_SUGGESTIONS = [
  'Binance Futuros',
  'Bitso',
  'Bybit',
  'IBKR',
  'Exness MT5',
  'Deriv MT5',
];

const SETUP_SUGGESTIONS = [
  'Liquidity Sweep',
  'Breakout',
  'EMA Pullback',
  'FVG Reversal',
  'ORB Opening Range',
  'Swing Structure',
];

const MISTAKE_SUGGESTIONS = [
  'Ninguno',
  'FOMO',
  'Sin SL',
  'Sobreapalancado',
  'Fuera de horario',
  'Cierre anticipado',
  'Revenge Trading',
];

const fmtUsd = (val?: number | null, signed = false, currency = 'USD'): string => {
  const num = Number(val || 0);
  const absFormatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  const prefix = currency === 'USDT' ? 'USDT ' : currency === 'ARS' ? 'ARS $' : '$';
  if (num < 0) return `-${prefix}${absFormatted}`;
  if (signed && num > 0) return `+${prefix}${absFormatted}`;
  return `${prefix}${absFormatted}`;
};

export const CarteraPage: React.FC = () => {
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('RESUMEN');

  // Filtros
  const [assetFilter, setAssetFilter] = useState<'ALL' | 'LIQUID' | 'INVESTED'>('ALL');
  const [assetTypeFilter, setAssetTypeFilter] = useState<string>('ALL');
  const [accountTypeFilter, setAccountTypeFilter] = useState<'ALL' | 'REAL' | 'PROP_FIRM'>('ALL');
  const [tradeDirectionFilter, setTradeDirectionFilter] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL');
  const [tradeMistakeFilter, setTradeMistakeFilter] = useState<string>('ALL');

  // Modales CRUD
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<WalletAsset | null>(null);
  const [assetForm, setAssetForm] = useState({
    name: '',
    assetType: 'CRYPTO',
    symbol: 'USDT',
    amount: '',
    usdValue: '',
    platform: '',
    isInvested: false,
    yieldType: 'NONE',
    apyPercent: '',
    apyOrNote: '',
  });

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<PropAccount | null>(null);
  const [accountForm, setAccountForm] = useState({
    accountType: 'REAL' as 'REAL' | 'PROP_FIRM',
    firmName: '',
    brokerOrPlatform: '',
    currency: 'USD' as 'USD' | 'USDT' | 'ARS',
    initialDeposit: '',
    accountSize: '50000',
    currentBalance: '',
    phase: 'LIVE_REAL',
    profitTarget: '',
    maxDrawdown: '',
    nextPayoutDate: '',
    payoutNotes: '',
  });

  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<TradeLog | null>(null);
  const [tradeForm, setTradeForm] = useState({
    date: getArgentinaTodayStr(),
    pair: 'NQ',
    direction: 'LONG',
    accountId: '',
    accountSource: '',
    entryPrice: '',
    stopLoss: '',
    takeProfit: '',
    pnlUsd: '',
    rMultiple: '',
    setupTag: 'Liquidity Sweep',
    mistakeTag: 'Ninguno',
    notes: '',
    syncAccountBalance: false,
  });

  const loadOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getFinanceOverview();
      setOverview(data);
    } catch (err: any) {
      setError(err?.message || 'No se pudieron cargar los datos de cartera y trading.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  // --- Handlers Asset ---
  const openCreateAsset = () => {
    setEditingAsset(null);
    setAssetForm({
      name: '',
      assetType: 'CRYPTO',
      symbol: 'USDT',
      amount: '',
      usdValue: '',
      platform: '',
      isInvested: false,
      yieldType: 'NONE',
      apyPercent: '',
      apyOrNote: '',
    });
    setIsAssetModalOpen(true);
  };

  const openEditAsset = (asset: WalletAsset) => {
    setEditingAsset(asset);
    setAssetForm({
      name: asset.name,
      assetType: asset.assetType,
      symbol: asset.symbol,
      amount: String(asset.amount),
      usdValue: String(asset.usdValue),
      platform: asset.platform,
      isInvested: Boolean(asset.isInvested),
      yieldType: asset.yieldType || (asset.isInvested ? 'FLEXIBLE' : 'NONE'),
      apyPercent: asset.apyPercent != null ? String(asset.apyPercent) : '',
      apyOrNote: asset.apyOrNote || '',
    });
    setIsAssetModalOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const parsedApy = assetForm.apyPercent !== '' ? Math.max(0, Number(assetForm.apyPercent)) : null;
      const effectiveInvested =
        assetForm.isInvested ||
        (parsedApy !== null && parsedApy > 0) ||
        assetForm.yieldType !== 'NONE';

      const payload: Partial<WalletAsset> = {
        name: assetForm.name.trim(),
        assetType: assetForm.assetType,
        symbol: assetForm.symbol.trim().toUpperCase() || 'USD',
        amount: Number(assetForm.amount || 0),
        usdValue: Number(assetForm.usdValue || 0),
        platform: assetForm.platform.trim() || 'Cuenta Propia',
        isInvested: effectiveInvested,
        yieldType: assetForm.yieldType,
        apyPercent: parsedApy,
        apyOrNote: assetForm.apyOrNote.trim() || null,
      };
      if (editingAsset) {
        await api.updateWalletAsset(editingAsset.id, payload);
      } else {
        await api.createWalletAsset(payload);
      }
      setIsAssetModalOpen(false);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Error al guardar activo.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAssetInvested = async (asset: WalletAsset) => {
    try {
      await api.updateWalletAsset(asset.id, { isInvested: !asset.isInvested });
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'No se pudo actualizar estado de liquidez.');
    }
  };

  const handleDeleteAsset = async (id: string) => {
    try {
      await api.deleteWalletAsset(id);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Error al eliminar activo.');
    }
  };

  // --- Handlers Trading Accounts (REAL & PROP_FIRM) ---
  const openCreateAccount = (defaultType: 'REAL' | 'PROP_FIRM' = 'REAL') => {
    setEditingAccount(null);
    setAccountForm({
      accountType: defaultType,
      firmName: defaultType === 'REAL' ? '' : 'FTMO',
      brokerOrPlatform: defaultType === 'REAL' ? 'Binance Futuros' : 'MT5',
      currency: 'USD',
      initialDeposit: defaultType === 'REAL' ? '1000' : '',
      accountSize: defaultType === 'REAL' ? '1000' : '50000',
      currentBalance: defaultType === 'REAL' ? '1000' : '50000',
      phase: defaultType === 'REAL' ? 'LIVE_REAL' : 'PHASE_1',
      profitTarget: defaultType === 'REAL' ? '' : '5000',
      maxDrawdown: defaultType === 'REAL' ? '' : '5000',
      nextPayoutDate: '',
      payoutNotes: '',
    });
    setIsAccountModalOpen(true);
  };

  const openEditAccount = (acc: PropAccount) => {
    const accType = acc.accountType === 'REAL' ? 'REAL' : 'PROP_FIRM';
    setEditingAccount(acc);
    setAccountForm({
      accountType: accType,
      firmName: acc.firmName,
      brokerOrPlatform: acc.brokerOrPlatform || acc.firmName,
      currency: (acc.currency as any) || 'USD',
      initialDeposit:
        acc.initialDeposit != null
          ? String(acc.initialDeposit)
          : accType === 'REAL'
          ? String(acc.accountSize)
          : '',
      accountSize: String(acc.accountSize),
      currentBalance: String(acc.currentBalance),
      phase: acc.phase || (accType === 'REAL' ? 'LIVE_REAL' : 'PHASE_1'),
      profitTarget: acc.profitTarget != null ? String(acc.profitTarget) : '',
      maxDrawdown: acc.maxDrawdown != null ? String(acc.maxDrawdown) : '',
      nextPayoutDate:
        acc.nextPayoutDateStr || (acc.nextPayoutDate ? extractCalendarDateStr(acc.nextPayoutDate) : ''),
      payoutNotes: acc.payoutNotes || '',
    });
    setIsAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const isReal = accountForm.accountType === 'REAL';
      const initialDepNum =
        accountForm.initialDeposit !== '' ? Number(accountForm.initialDeposit) : Number(accountForm.currentBalance || 0);
      const sizeNum = isReal ? initialDepNum : Number(accountForm.accountSize || 0);
      const balNum =
        accountForm.currentBalance !== '' ? Number(accountForm.currentBalance) : sizeNum;

      const payload: Partial<PropAccount> = {
        accountType: accountForm.accountType,
        firmName: accountForm.firmName.trim() || accountForm.brokerOrPlatform.trim(),
        brokerOrPlatform: accountForm.brokerOrPlatform.trim() || accountForm.firmName.trim(),
        currency: accountForm.currency,
        initialDeposit: isReal ? initialDepNum : null,
        accountSize: sizeNum,
        currentBalance: balNum,
        phase: isReal
          ? accountForm.phase === 'BREACHED'
            ? 'BREACHED'
            : 'LIVE_REAL'
          : accountForm.phase === 'LIVE_REAL'
          ? 'PHASE_1'
          : accountForm.phase,
        profitTarget: !isReal && accountForm.profitTarget !== '' ? Number(accountForm.profitTarget) : null,
        maxDrawdown: !isReal && accountForm.maxDrawdown !== '' ? Number(accountForm.maxDrawdown) : null,
        nextPayoutDate: !isReal && accountForm.nextPayoutDate ? accountForm.nextPayoutDate : null,
        payoutNotes: accountForm.payoutNotes.trim() || null,
      };

      if (editingAccount) {
        await api.updatePropAccount(editingAccount.id, payload);
      } else {
        await api.createPropAccount(payload);
      }
      setIsAccountModalOpen(false);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Error al guardar cuenta de trading.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    try {
      await api.deletePropAccount(id);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Error al eliminar cuenta de trading.');
    }
  };

  // --- Handlers TradeLog ---
  const formatAccountOptionLabel = (acc: PropAccount): string => {
    const isReal = acc.accountType === 'REAL';
    if (isReal) {
      return `[Real] ${acc.firmName}${acc.brokerOrPlatform && acc.brokerOrPlatform !== acc.firmName ? ` (${acc.brokerOrPlatform})` : ''}`;
    }
    return `[Fondeo] ${acc.firmName} ${fmtUsd(acc.accountSize).replace('.00', '')}`;
  };

  const openCreateTrade = () => {
    setEditingTrade(null);
    const firstAcc = overview?.propAccounts?.[0];
    const defaultSource = firstAcc ? formatAccountOptionLabel(firstAcc) : 'Cuenta Propia';
    setTradeForm({
      date: getArgentinaTodayStr(),
      pair: 'NQ',
      direction: 'LONG',
      accountId: firstAcc?.id || '',
      accountSource: defaultSource,
      entryPrice: '',
      stopLoss: '',
      takeProfit: '',
      pnlUsd: '',
      rMultiple: '',
      setupTag: 'Liquidity Sweep',
      mistakeTag: 'Ninguno',
      notes: '',
      syncAccountBalance: false,
    });
    setIsTradeModalOpen(true);
  };

  const openEditTrade = (trade: TradeLog) => {
    setEditingTrade(trade);
    setTradeForm({
      date: extractCalendarDateStr(trade.date),
      pair: trade.pair,
      direction: trade.direction,
      accountId: trade.accountId || '',
      accountSource: trade.accountSource,
      entryPrice: String(trade.entryPrice),
      stopLoss: trade.stopLoss != null ? String(trade.stopLoss) : '',
      takeProfit: trade.takeProfit != null ? String(trade.takeProfit) : '',
      pnlUsd: String(trade.pnlUsd),
      rMultiple: trade.rMultiple != null ? String(trade.rMultiple) : '',
      setupTag: trade.setupTag || '',
      mistakeTag: trade.mistakeTag || 'Ninguno',
      notes: trade.notes || '',
      syncAccountBalance: false,
    });
    setIsTradeModalOpen(true);
  };

  const handleAutoEstimateR = () => {
    const entry = Number(tradeForm.entryPrice);
    const sl = Number(tradeForm.stopLoss);
    const tp = Number(tradeForm.takeProfit);
    const pnl = Number(tradeForm.pnlUsd);
    if (!entry || !sl || Math.abs(entry - sl) < 1e-9) return;
    if (tp && !Number.isNaN(tp)) {
      const risk = Math.abs(entry - sl);
      const reward = Math.abs(tp - entry);
      const plannedR = Number((reward / risk).toFixed(2));
      const signedR = pnl < 0 ? -Math.min(1, plannedR) : plannedR;
      setTradeForm((prev) => ({ ...prev, rMultiple: String(signedR) }));
    }
  };

  const handleSaveTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const payload: Partial<TradeLog> = {
        date: tradeForm.date,
        pair: tradeForm.pair.trim().toUpperCase(),
        direction: tradeForm.direction,
        accountId: tradeForm.accountId || null,
        accountSource: tradeForm.accountSource.trim() || 'Cuenta Principal',
        entryPrice: Number(tradeForm.entryPrice || 0),
        stopLoss: tradeForm.stopLoss !== '' ? Number(tradeForm.stopLoss) : null,
        takeProfit: tradeForm.takeProfit !== '' ? Number(tradeForm.takeProfit) : null,
        pnlUsd: Number(tradeForm.pnlUsd || 0),
        rMultiple: tradeForm.rMultiple !== '' ? Number(tradeForm.rMultiple) : null,
        setupTag: tradeForm.setupTag.trim() || null,
        mistakeTag: tradeForm.mistakeTag.trim() || 'Ninguno',
        notes: tradeForm.notes.trim() || null,
        syncAccountBalance: !editingTrade && Boolean(tradeForm.accountId) && tradeForm.syncAccountBalance,
      };
      if (editingTrade) {
        await api.updateTradeLog(editingTrade.id, payload);
      } else {
        await api.createTradeLog(payload);
      }
      setIsTradeModalOpen(false);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Error al guardar operación.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrade = async (id: string) => {
    try {
      await api.deleteTradeLog(id);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Error al eliminar operación.');
    }
  };

  // --- Derived Lists ---
  const assets = overview?.assets || [];
  const allTradingAccounts = overview?.propAccounts || [];
  const realAccounts = useMemo(
    () =>
      overview?.realAccounts ||
      allTradingAccounts.filter((a) => a.accountType === 'REAL'),
    [overview?.realAccounts, allTradingAccounts]
  );
  const propFirmAccounts = useMemo(
    () =>
      overview?.propFirmAccounts ||
      allTradingAccounts.filter((a) => a.accountType !== 'REAL'),
    [overview?.propFirmAccounts, allTradingAccounts]
  );

  const trades = overview?.trades || [];
  const portfolio = overview?.portfolio;
  const realAccountsSummary = overview?.realAccountsSummary;
  const propSummary = overview?.propSummary;
  const tradingMetrics = overview?.tradingMetrics;

  const realNetWorthUsd = portfolio?.realNetWorthUsd ?? portfolio?.totalNetWorthUsd ?? 0;
  const yieldingAssetsUsd = portfolio?.yieldingAssetsUsd ?? portfolio?.investedCapitalUsd ?? 0;
  const avgYieldApy = portfolio?.avgYieldApy ?? 0;
  const realTradingCapitalUsd = realAccountsSummary?.totalBalanceUsd ?? portfolio?.realTradingCapitalUsd ?? 0;
  const realTradingRoi = realAccountsSummary?.roiPct ?? portfolio?.realTradingRoi ?? 0;
  const realTradingPnlUsd = realAccountsSummary?.totalPnlUsd ?? portfolio?.realTradingPnlUsd ?? 0;
  const propFundedCapitalUsd = propSummary?.propFundedCapitalUsd ?? propSummary?.totalFundingUsd ?? 0;

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      const isYielding =
        Boolean(a.isInvested) ||
        (typeof a.apyPercent === 'number' && a.apyPercent > 0) ||
        (Boolean(a.yieldType) && a.yieldType !== 'NONE');
      if (assetFilter === 'LIQUID' && isYielding) return false;
      if (assetFilter === 'INVESTED' && !isYielding) return false;
      if (assetTypeFilter !== 'ALL' && a.assetType !== assetTypeFilter) return false;
      return true;
    });
  }, [assets, assetFilter, assetTypeFilter]);

  const filteredTrades = useMemo(() => {
    return trades.filter((t) => {
      if (tradeDirectionFilter !== 'ALL' && t.direction !== tradeDirectionFilter) return false;
      if (tradeMistakeFilter !== 'ALL') {
        const tag = t.mistakeTag?.trim() || 'Ninguno';
        if (tag !== tradeMistakeFilter) return false;
      }
      return true;
    });
  }, [trades, tradeDirectionFilter, tradeMistakeFilter]);

  // SVG Equity Curve Geometry
  const equityChart = useMemo(() => {
    const curve = tradingMetrics?.equityCurve || [];
    if (curve.length === 0) return null;
    const width = 640;
    const height = 180;
    const padX = 18;
    const padY = 18;
    const values = [0, ...curve.map((pt) => pt.cumPnlUsd)];
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1, maxVal - minVal);

    const points = values.map((val, idx) => {
      const x =
        values.length === 1
          ? width / 2
          : padX + (idx / (values.length - 1)) * (width - padX * 2);
      const y = height - padY - ((val - minVal) / span) * (height - padY * 2);
      return { x, y, val };
    });

    const zeroY = height - padY - ((0 - minVal) / span) * (height - padY * 2);
    const polylinePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath = [
      `M ${points[0].x.toFixed(1)} ${zeroY.toFixed(1)}`,
      ...points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
      `L ${points[points.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)}`,
      'Z',
    ].join(' ');
    const lastVal = values[values.length - 1];
    return { width, height, zeroY, polylinePoints, areaPath, points, isPositive: lastVal >= 0, lastVal };
  }, [tradingMetrics?.equityCurve]);

  const modalEstimatedRoi = useMemo(() => {
    if (accountForm.accountType !== 'REAL') return null;
    const dep = Number(accountForm.initialDeposit);
    const bal = Number(accountForm.currentBalance);
    if (!dep || dep <= 0 || Number.isNaN(bal)) return null;
    return Number((((bal - dep) / dep) * 100).toFixed(2));
  }, [accountForm.accountType, accountForm.initialDeposit, accountForm.currentBalance]);

  return (
    <div className="max-w-[1600px] mx-auto p-4 sm:p-6 space-y-6 bg-[#09090B] text-white pb-24">
      {/* Header + Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
              <Wallet className="w-5 h-5 text-teal-400" />
              <span>Cartera, Inversiones & Trading</span>
            </h2>
            <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-teal-950/60 text-teal-300 border border-teal-800/60 uppercase">
              Quant Desk • UTC-3
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Patrimonio real (billeteras + brokers propios) separado del capital nocional fondeado, rendimientos APY y bitácora cuantitativa.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#161b22] text-zinc-300 border border-[#30363d] hover:border-zinc-500 hover:text-white transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={openCreateAsset}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#161b22] text-zinc-100 border border-[#30363d] hover:border-teal-500/50 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-teal-400" />
            <span>+ Activo / Liquidez</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateAccount('REAL')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#161b22] text-zinc-100 border border-[#30363d] hover:border-emerald-500/50 transition-all cursor-pointer"
          >
            <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
            <span>+ Cuenta Trading</span>
          </button>

          <button
            type="button"
            onClick={openCreateTrade}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-[#e50914] hover:bg-[#b80710] text-white shadow-[0_0_12px_rgba(229,9,20,0.35)] transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Registrar Trade</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-950/30 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 KPIs Principales: Patrimonio Real vs Rendimientos vs Cuentas Reales vs Fondeo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Patrimonio Real Total */}
        <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-bold uppercase tracking-wider text-[10px]">Patrimonio Real Total (USD)</span>
            <Landmark className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-2xl font-black font-mono text-white">
            {fmtUsd(realNetWorthUsd)}
          </div>
          <div className="text-[11px] text-zinc-400 flex items-center justify-between gap-2">
            <span className="truncate">Bancos, Wallets, Cripto & Brokers</span>
            <span className="text-teal-300 font-mono font-semibold shrink-0">
              +{fmtUsd(portfolio?.availableLiquidityUsd)} disp.
            </span>
          </div>
        </div>

        {/* KPI 2: Capital Generando Rendimiento */}
        <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-bold uppercase tracking-wider text-[10px]">Capital Generando Rendimiento</span>
            <Percent className="w-4 h-4 text-purple-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-purple-300">
              {fmtUsd(yieldingAssetsUsd)}
            </span>
            {avgYieldApy > 0 && (
              <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-200 border border-purple-700/50">
                ~{avgYieldApy}% APY
              </span>
            )}
          </div>
          <div className="text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Staking / FCI / Cuentas remuneradas</span>
            <span className="font-mono text-zinc-300">
              {realNetWorthUsd > 0 ? Math.round((yieldingAssetsUsd / realNetWorthUsd) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* KPI 3: Capital en Cuentas Reales (Trading) */}
        <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-bold uppercase tracking-wider text-[10px]">Capital en Cuentas Reales</span>
            <Briefcase className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black font-mono text-emerald-400">
              {fmtUsd(realTradingCapitalUsd)}
            </span>
            <span
              className={`text-[11px] font-mono font-bold ${
                realTradingRoi >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {realTradingRoi >= 0 ? '+' : ''}
              {realTradingRoi}% ROI
            </span>
          </div>
          <div className="text-[11px] text-zinc-400 flex items-center justify-between">
            <span>{realAccounts.length} {realAccounts.length === 1 ? 'cuenta real' : 'cuentas reales'}</span>
            <span className={`font-mono font-bold ${realTradingPnlUsd >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
              PnL: {fmtUsd(realTradingPnlUsd, true)}
            </span>
          </div>
        </div>

        {/* KPI 4: Capital Fondeado (Prop Firms) */}
        <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-2 shadow-lg">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="font-bold uppercase tracking-wider text-[10px]">Capital Fondeado (Prop Firms)</span>
            <Award className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-white">
              {fmtUsd(propFundedCapitalUsd)}
            </span>
            <span className="text-[11px] text-zinc-400">({propSummary?.activeCount || 0} activas)</span>
          </div>
          <div className="text-[11px] flex items-center justify-between">
            {propSummary?.nextPayout ? (
              <>
                <span className="text-zinc-400 truncate max-w-[130px]">{propSummary.nextPayout.firmName}</span>
                <span className="font-mono font-bold text-amber-300">
                  {propSummary.nextPayout.daysUntilPayout != null
                    ? propSummary.nextPayout.daysUntilPayout < 0
                      ? 'Retiro disponible'
                      : `Retiro: ${formatExamCountdownLabel(propSummary.nextPayout.daysUntilPayout)}`
                    : propSummary.nextPayout.nextPayoutDateStr || 'Programado'}
                </span>
              </>
            ) : (
              <span className="text-zinc-500">Nocional separado del patrimonio real</span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs de Navegación del Módulo */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#27272A]">
        {[
          { id: 'RESUMEN', label: 'Vista General', icon: Layers },
          { id: 'CARTERA', label: `Cartera & Liquidez (${assets.length})`, icon: Wallet },
          {
            id: 'CUENTAS',
            label: `Cuentas de Trading (Reales & Fondeo) (${allTradingAccounts.length})`,
            icon: Award,
          },
          { id: 'TRADING', label: `Bitácora & Métricas (${trades.length})`, icon: TrendingUp },
        ].map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as ActiveTab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer border-b-2 ${
                isActive
                  ? 'border-[#e50914] text-white bg-[#161b22]'
                  : 'border-transparent text-zinc-400 hover:text-white hover:bg-[#161b22]/50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#e50914]' : 'text-zinc-500'}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: VISTA GENERAL */}
      {activeTab === 'RESUMEN' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Curva de Equity & Diagnóstico Rápido */}
          <div className="lg:col-span-7 p-5 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-teal-400" />
                  <span>Curva de Equity Acumulada (Trades)</span>
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Evolución neta USD en {tradingMetrics?.totalTrades || 0} operaciones ({fmtUsd(tradingMetrics?.netPnlUsd, true)} • WR {tradingMetrics?.winRate ?? 0}%).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('TRADING')}
                className="text-xs font-bold text-teal-300 hover:text-teal-200 cursor-pointer"
              >
                Ver bitácora completa &rarr;
              </button>
            </div>

            {equityChart ? (
              <div className="p-3 rounded-xl bg-[#0d1117] border border-zinc-800">
                <svg viewBox={`0 0 ${equityChart.width} ${equityChart.height}`} className="w-full h-44 overflow-visible">
                  <line
                    x1="12"
                    x2={equityChart.width - 12}
                    y1={equityChart.zeroY}
                    y2={equityChart.zeroY}
                    stroke="#3f3f46"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <path
                    d={equityChart.areaPath}
                    fill={equityChart.isPositive ? 'rgba(20, 184, 166, 0.14)' : 'rgba(244, 63, 94, 0.14)'}
                  />
                  <polyline
                    fill="none"
                    stroke={equityChart.isPositive ? '#14b8a6' : '#f43f5e'}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={equityChart.polylinePoints}
                  />
                  {equityChart.points.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r="3"
                      fill={pt.val >= 0 ? '#2dd4bf' : '#fb7185'}
                    />
                  ))}
                </svg>
              </div>
            ) : (
              <div className="p-8 rounded-xl bg-[#0d1117] border border-dashed border-zinc-800 text-center space-y-2">
                <BarChart3 className="w-6 h-6 text-zinc-600 mx-auto" />
                <p className="text-xs text-zinc-400">
                  Registrá tus primeros trades para visualizar tu curva de equity y métricas de mejora.
                </p>
              </div>
            )}

            {/* Insights Quant de Mejora */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#0d1117] border border-emerald-500/25 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mejor Setup
                </span>
                {tradingMetrics?.bestSetup ? (
                  <>
                    <div className="text-sm font-extrabold text-white">{tradingMetrics.bestSetup.setupTag}</div>
                    <div className="text-[11px] font-mono text-zinc-400">
                      WR {tradingMetrics.bestSetup.winRate}% • {fmtUsd(tradingMetrics.bestSetup.netPnlUsd, true)} ({tradingMetrics.bestSetup.count} trades)
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-500">Sin datos de setups aún.</p>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-[#0d1117] border border-rose-500/25 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Principal Fuga de Capital
                </span>
                {tradingMetrics?.topMistake ? (
                  <>
                    <div className="text-sm font-extrabold text-white">{tradingMetrics.topMistake.mistakeTag}</div>
                    <div className="text-[11px] font-mono text-rose-300">
                      {fmtUsd(tradingMetrics.topMistake.netPnlUsd, true)} en {tradingMetrics.topMistake.count} errores
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-emerald-400 font-semibold">
                    Sin errores psicológicos registrados. ¡Excelente disciplina!
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Distribución Patrimonio Real + Cuentas Reales & Fondeo */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-5 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white">Distribución de Patrimonio Real</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('CARTERA')}
                  className="text-xs font-bold text-teal-300 hover:text-teal-200 cursor-pointer"
                >
                  Gestionar &rarr;
                </button>
              </div>

              <div className="space-y-3">
                {[
                  ...ASSET_TYPE_OPTIONS.map((o) => ({
                    key: o.value,
                    label: o.label,
                    val: portfolio?.byAssetType?.[o.value] || 0,
                    barClass: 'bg-teal-500',
                  })),
                  {
                    key: 'REAL_TRADING',
                    label: 'Trading Real (Brokers Propios)',
                    val: realTradingCapitalUsd,
                    barClass: 'bg-emerald-400',
                  },
                ].map((item) => {
                  const pct =
                    realNetWorthUsd > 0 ? Math.round((item.val / realNetWorthUsd) * 100) : 0;
                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-300 font-semibold">{item.label}</span>
                        <span className="font-mono text-white font-bold">
                          {fmtUsd(item.val)} <span className="text-zinc-500">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full ${item.barClass} transition-all`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-white">Cuentas de Trading (Reales & Fondeo)</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('CUENTAS')}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  Ver todas &rarr;
                </button>
              </div>

              {allTradingAccounts.length > 0 ? (
                <div className="space-y-2.5">
                  {allTradingAccounts.slice(0, 4).map((acc) => {
                    const isReal = acc.accountType === 'REAL';
                    const phaseMeta =
                      PROP_PHASE_OPTIONS.find((p) => p.value === acc.phase) || PROP_PHASE_OPTIONS[0];
                    return (
                      <div
                        key={acc.id}
                        className="p-3 rounded-xl bg-[#0d1117] border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border uppercase ${
                                isReal
                                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                                  : 'bg-violet-950/70 text-violet-300 border-violet-700/60'
                              }`}
                            >
                              {isReal ? 'CUENTA REAL' : 'FONDEO'}
                            </span>
                            <span className="text-xs font-extrabold text-white truncate">
                              {acc.firmName}
                              {!isReal && ` ${fmtUsd(acc.accountSize).replace('.00', '')}`}
                            </span>
                            {!isReal && (
                              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${phaseMeta.badge}`}>
                                {phaseMeta.label}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                            Balance: {fmtUsd(acc.currentBalance, false, acc.currency)} ({fmtUsd(acc.pnlUsd, true)} / {acc.roiPct ?? acc.pnlPct ?? 0}%)
                          </div>
                        </div>
                        {!isReal && acc.nextPayoutDateStr && (
                          <span className="text-[10px] font-mono font-bold text-amber-300 shrink-0">
                            {acc.daysUntilPayout != null
                              ? acc.daysUntilPayout < 0
                                ? 'Retiro listo'
                                : formatExamCountdownLabel(acc.daysUntilPayout)
                              : acc.nextPayoutDateStr}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">No tenés cuentas reales o de fondeo cargadas todavía.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CARTERA & LIQUIDEZ */}
      {activeTab === 'CARTERA' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: 'ALL', label: 'Todo' },
                { id: 'LIQUID', label: 'Liquidez Disponible' },
                { id: 'INVESTED', label: 'Generando Rendimiento' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAssetFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    assetFilter === f.id
                      ? 'bg-white text-black'
                      : 'bg-[#161b22] text-zinc-400 border border-[#30363d] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}

              <select
                value={assetTypeFilter}
                onChange={(e) => setAssetTypeFilter(e.target.value)}
                className="bg-[#161b22] border border-[#30363d] rounded-xl px-3 py-1.5 text-xs text-zinc-200 focus:outline-none"
              >
                <option value="ALL">Todos los tipos</option>
                {ASSET_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateAsset}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar Activo / Billetera</span>
            </button>
          </div>

          {filteredAssets.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAssets.map((asset) => {
                const typeMeta = ASSET_TYPE_OPTIONS.find((t) => t.value === asset.assetType) || ASSET_TYPE_OPTIONS[0];
                const yieldLabel = YIELD_TYPE_OPTIONS.find((y) => y.value === asset.yieldType)?.label;
                const hasYield =
                  Boolean(asset.isInvested) ||
                  (typeof asset.apyPercent === 'number' && asset.apyPercent > 0) ||
                  (Boolean(asset.yieldType) && asset.yieldType !== 'NONE');

                return (
                  <div
                    key={asset.id}
                    className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] flex flex-col justify-between gap-3 hover:border-zinc-500 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-white truncate">{asset.name}</span>
                          <span className={`text-[9px] font-mono px-2 py-0.5 rounded border ${typeMeta.badge}`}>
                            {typeMeta.label}
                          </span>
                          {typeof asset.apyPercent === 'number' && asset.apyPercent > 0 && (
                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded border bg-purple-950/70 text-purple-200 border-purple-700/60">
                              {asset.apyPercent}% APY
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          {asset.platform} • {asset.amount} {asset.symbol}
                          {asset.yieldType && asset.yieldType !== 'NONE' && yieldLabel ? ` • ${yieldLabel}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditAsset(asset)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                          title="Editar"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset.id)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                      <div>
                        <span className="text-lg font-black font-mono text-white">{fmtUsd(asset.usdValue)}</span>
                        {asset.apyOrNote && (
                          <span className="block text-[10px] text-zinc-400 mt-0.5">{asset.apyOrNote}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleAssetInvested(asset)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                          hasYield
                            ? 'bg-purple-950/60 text-purple-300 border-purple-700/60 hover:bg-purple-900/60'
                            : 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/60'
                        }`}
                        title="Clic para alternar entre Liquidez Ociosa y Rendimiento / Invertido"
                      >
                        {hasYield ? 'Rindiendo / Inv.' : 'Liquidez Disp.'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-10 rounded-2xl bg-[#161b22] border border-dashed border-[#30363d] text-center space-y-3">
              <Wallet className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-sm font-bold text-white">Sin activos en esta vista</p>
              <p className="text-xs text-zinc-400">
                Agregá tus cuentas bancarias, Mercado Pago, Bitso, Binance, Ledger o FCI con rendimiento para medir liquidez vs inversión en tiempo real.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CUENTAS DE TRADING (REALES & FONDEO) */}
      {activeTab === 'CUENTAS' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: 'ALL', label: `Todas (${allTradingAccounts.length})` },
                { id: 'REAL', label: `Cuentas Reales (${realAccounts.length})` },
                { id: 'PROP_FIRM', label: `Prop Firms (${propFirmAccounts.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAccountTypeFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    accountTypeFilter === f.id
                      ? 'bg-white text-black'
                      : 'bg-[#161b22] text-zinc-400 border border-[#30363d] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => openCreateAccount('REAL')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Cuenta Real</span>
              </button>
              <button
                type="button"
                onClick={() => openCreateAccount('PROP_FIRM')}
                className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Cuenta Fondeo</span>
              </button>
            </div>
          </div>

          {/* SECCIÓN 1: MIS CUENTAS REALES (Capital Propio) */}
          {(accountTypeFilter === 'ALL' || accountTypeFilter === 'REAL') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                    Mis Cuentas Reales (Capital Propio)
                  </h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-700/50">
                    Suma al Patrimonio Real
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  Total: {fmtUsd(realTradingCapitalUsd)}
                </span>
              </div>

              {realAccounts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {realAccounts.map((acc) => {
                    const deposit = acc.initialDeposit ?? acc.accountSize;
                    const pnl = acc.pnlUsd ?? acc.currentBalance - deposit;
                    const roi = acc.roiPct ?? acc.pnlPct ?? (deposit > 0 ? Number(((pnl / deposit) * 100).toFixed(2)) : 0);

                    return (
                      <div
                        key={acc.id}
                        className="p-5 rounded-2xl bg-[#161b22] border border-emerald-500/30 space-y-4 shadow-lg"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded border bg-emerald-500/15 text-emerald-300 border-emerald-500/40 uppercase">
                                CUENTA REAL
                              </span>
                              <h4 className="text-base font-extrabold text-white truncate">
                                {acc.firmName}
                              </h4>
                              <span className="text-[10px] font-mono text-zinc-300 bg-[#0d1117] px-2 py-0.5 rounded border border-zinc-800">
                                {acc.brokerOrPlatform || acc.firmName} • {acc.currency || 'USD'}
                              </span>
                            </div>

                            <div className="flex items-baseline gap-3 mt-2 flex-wrap">
                              <span className="text-xl font-black font-mono text-white">
                                {fmtUsd(acc.currentBalance, false, acc.currency)}
                              </span>
                              <span
                                className={`text-xs font-mono font-extrabold px-2 py-0.5 rounded-lg border ${
                                  roi >= 0
                                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                                    : 'bg-rose-950/60 text-rose-300 border-rose-700/50'
                                }`}
                              >
                                {roi >= 0 ? '+' : ''}
                                {roi}% ROI ({fmtUsd(pnl, true, acc.currency)})
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditAccount(acc)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                              title="Editar cuenta real"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAccount(acc.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              title="Eliminar cuenta real"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-zinc-800">
                          <div>
                            <span className="text-[10px] uppercase text-zinc-500 block">Depósito Inicial</span>
                            <span className="font-mono font-bold text-zinc-200">
                              {fmtUsd(deposit, false, acc.currency)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-zinc-500 block">Trades Auditados</span>
                            <span className="font-mono font-bold text-zinc-200">
                              {acc.tradesCount ?? 0} ops ({fmtUsd(acc.tradesNetPnlUsd ?? 0, true)})
                            </span>
                          </div>
                        </div>

                        {acc.payoutNotes && (
                          <p className="text-[11px] text-zinc-400 bg-[#0d1117] px-3 py-2 rounded-xl border border-zinc-800">
                            {acc.payoutNotes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-7 rounded-2xl bg-[#161b22] border border-dashed border-emerald-900/60 text-center space-y-2.5">
                  <Briefcase className="w-7 h-7 text-emerald-500/70 mx-auto" />
                  <p className="text-sm font-bold text-white">Sin cuentas reales registradas</p>
                  <p className="text-xs text-zinc-400">
                    Cargá tus cuentas propias en Binance, Bitso, Bybit, IBKR o MT5 para medir su ROI real e integrarlas a tu Patrimonio Real Total.
                  </p>
                  <button
                    type="button"
                    onClick={() => openCreateAccount('REAL')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar Cuenta Real</span>
                  </button>
                </div>
              )}
            </section>
          )}

          {/* SECCIÓN 2: MIS CUENTAS DE FONDEO (Prop Firms) */}
          {(accountTypeFilter === 'ALL' || accountTypeFilter === 'PROP_FIRM') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-violet-400" />
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                    Mis Cuentas de Fondeo (Prop Firms)
                  </h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-violet-950/60 text-violet-300 border border-violet-700/50">
                    Capital Nocional
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-violet-300">
                  Fondeo: {fmtUsd(propFundedCapitalUsd)}
                </span>
              </div>

              {propFirmAccounts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {propFirmAccounts.map((acc) => {
                    const phaseMeta = PROP_PHASE_OPTIONS.find((p) => p.value === acc.phase) || PROP_PHASE_OPTIONS[0];
                    const pnl = acc.pnlUsd ?? acc.currentBalance - acc.accountSize;
                    return (
                      <div
                        key={acc.id}
                        className="p-5 rounded-2xl bg-[#161b22] border border-violet-500/30 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded border bg-violet-500/15 text-violet-300 border-violet-500/40 uppercase">
                                FONDEO
                              </span>
                              <h4 className="text-base font-extrabold text-white">{acc.firmName}</h4>
                              <span className="text-xs font-mono text-zinc-300 bg-[#0d1117] px-2 py-0.5 rounded border border-zinc-800">
                                {fmtUsd(acc.accountSize).replace('.00', '')}
                              </span>
                              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${phaseMeta.badge}`}>
                                {phaseMeta.label}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400 mt-1">
                              Balance actual:{' '}
                              <strong className="text-white font-mono">{fmtUsd(acc.currentBalance)}</strong>{' '}
                              <span className={`font-mono font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                ({fmtUsd(pnl, true)} / {acc.pnlPct ?? 0}%)
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditAccount(acc)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAccount(acc.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {acc.profitTarget != null && acc.profitTarget > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-zinc-400">Meta de Ganancia ({fmtUsd(acc.profitTarget)})</span>
                              <span className="font-mono font-bold text-teal-300">{acc.progressToTargetPct ?? 0}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-teal-500 to-emerald-400"
                                style={{ width: `${Math.min(100, Math.max(0, acc.progressToTargetPct ?? 0))}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-zinc-800">
                          <div>
                            <span className="text-[10px] uppercase text-zinc-500 block">Drawdown Restante</span>
                            <span className="font-mono font-bold text-zinc-200">
                              {acc.drawdownRemainingUsd != null ? fmtUsd(acc.drawdownRemainingUsd) : 'N/D'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-zinc-500 block flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-amber-400" /> Próximo Retiro
                            </span>
                            <span className="font-mono font-bold text-amber-300">
                              {acc.nextPayoutDateStr ? (
                                <>
                                  {acc.nextPayoutDateStr}{' '}
                                  {acc.daysUntilPayout != null && (
                                    <span className="text-[10px] text-amber-200">
                                      ({acc.daysUntilPayout < 0 ? 'Disponible' : formatExamCountdownLabel(acc.daysUntilPayout)})
                                    </span>
                                  )}
                                </>
                              ) : (
                                'Sin fecha'
                              )}
                            </span>
                          </div>
                        </div>

                        {acc.payoutNotes && (
                          <p className="text-[11px] text-zinc-400 bg-[#0d1117] px-3 py-2 rounded-xl border border-zinc-800">
                            {acc.payoutNotes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-7 rounded-2xl bg-[#161b22] border border-dashed border-[#30363d] text-center space-y-2">
                  <Award className="w-7 h-7 text-zinc-600 mx-auto" />
                  <p className="text-sm font-bold text-white">Sin cuentas de fondeo registradas</p>
                  <p className="text-xs text-zinc-400">
                    Cargá tus evaluaciones y cuentas live (FTMO, FundedNext, The5ers) para controlar targets, drawdown y fechas de retiro.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 4: BITÁCORA DE TRADES & MÉTRICAS DE MEJORA */}
      {activeTab === 'TRADING' && (
        <div className="space-y-6">
          {/* KPIs Quant */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Trades Totales', val: String(tradingMetrics?.totalTrades ?? 0), color: 'text-white' },
              {
                label: 'Win Rate',
                val: `${tradingMetrics?.winRate ?? 0}%`,
                color: (tradingMetrics?.winRate ?? 0) >= 50 ? 'text-emerald-400' : 'text-amber-300',
              },
              {
                label: 'Profit Factor',
                val: String(tradingMetrics?.profitFactor ?? 0),
                color: (tradingMetrics?.profitFactor ?? 0) >= 1.5 ? 'text-teal-300' : 'text-zinc-200',
              },
              {
                label: 'Expectancy / Trade',
                val: fmtUsd(tradingMetrics?.expectancyUsd, true),
                color: (tradingMetrics?.expectancyUsd ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400',
              },
              {
                label: 'Avg R-Multiple',
                val: `${(tradingMetrics?.avgRMultiple ?? 0) >= 0 ? '+' : ''}${tradingMetrics?.avgRMultiple ?? 0}R`,
                color: (tradingMetrics?.avgRMultiple ?? 0) >= 0 ? 'text-teal-300' : 'text-rose-400',
              },
              {
                label: 'Discipline Score',
                val: `${tradingMetrics?.disciplineScore ?? 100}%`,
                color: (tradingMetrics?.disciplineScore ?? 100) >= 85 ? 'text-emerald-400' : 'text-amber-400',
              },
            ].map((k) => (
              <div key={k.label} className="p-3.5 rounded-2xl bg-[#161b22] border border-[#30363d]">
                <span className="text-[10px] font-bold uppercase text-zinc-500 block">{k.label}</span>
                <span className={`text-lg font-black font-mono mt-1 block ${k.color}`}>{k.val}</span>
              </div>
            ))}
          </div>

          {/* Setup Breakdown vs Mistake Cost Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-400" />
                <span>Rendimiento por Setup</span>
              </h4>
              {tradingMetrics?.setupBreakdown && tradingMetrics.setupBreakdown.length > 0 ? (
                <div className="space-y-2">
                  {tradingMetrics.setupBreakdown.map((s) => (
                    <div
                      key={s.setupTag}
                      className="p-2.5 rounded-xl bg-[#0d1117] border border-zinc-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-white">{s.setupTag}</span>
                        <span className="text-[11px] text-zinc-500 ml-2">
                          {s.count} trades • WR {s.winRate}%
                          {s.avgR != null ? ` • ${s.avgR >= 0 ? '+' : ''}${s.avgR}R` : ''}
                        </span>
                      </div>
                      <span className={`font-mono font-bold ${s.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {fmtUsd(s.netPnlUsd, true)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Etiquetá tus trades con Setup para identificar tus estrategias ganadoras.</p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>Auditoría de Errores (Fugas de Capital)</span>
              </h4>
              {tradingMetrics?.mistakeBreakdown && tradingMetrics.mistakeBreakdown.length > 0 ? (
                <div className="space-y-2">
                  {tradingMetrics.mistakeBreakdown.map((m) => (
                    <div
                      key={m.mistakeTag}
                      className="p-2.5 rounded-xl bg-[#0d1117] border border-rose-500/20 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-rose-200">{m.mistakeTag}</span>
                        <span className="text-[11px] text-zinc-500 ml-2">{m.count} veces</span>
                      </div>
                      <span className={`font-mono font-bold ${m.netPnlUsd >= 0 ? 'text-amber-300' : 'text-rose-400'}`}>
                        {fmtUsd(m.netPnlUsd, true)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-emerald-400">
                  Ningún error psicológico registrado en la bitácora. ¡Mantené esa ejecución!
                </p>
              )}
            </div>
          </div>

          {/* Filtros + Tabla de Bitácora */}
          <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase text-zinc-500 flex items-center gap-1">
                  <Filter className="w-3 h-3" /> Filtros:
                </span>
                {(['ALL', 'LONG', 'SHORT'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setTradeDirectionFilter(dir)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      tradeDirectionFilter === dir
                        ? 'bg-white text-black'
                        : 'bg-[#0d1117] text-zinc-400 border border-zinc-800 hover:text-white'
                    }`}
                  >
                    {dir === 'ALL' ? 'Todas' : dir}
                  </button>
                ))}
                <select
                  value={tradeMistakeFilter}
                  onChange={(e) => setTradeMistakeFilter(e.target.value)}
                  className="bg-[#0d1117] border border-zinc-800 rounded-lg px-2.5 py-1 text-xs text-zinc-200 focus:outline-none"
                >
                  <option value="ALL">Todos los errores</option>
                  {MISTAKE_SUGGESTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={openCreateTrade}
                className="px-3.5 py-2 rounded-xl bg-[#e50914] hover:bg-[#b80710] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuevo Trade</span>
              </button>
            </div>

            {filteredTrades.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[10px] uppercase text-zinc-500">
                      <th className="py-2.5 px-2">Fecha</th>
                      <th className="py-2.5 px-2">Par / Dir</th>
                      <th className="py-2.5 px-2">Cuenta</th>
                      <th className="py-2.5 px-2">Entrada / SL / TP</th>
                      <th className="py-2.5 px-2">Setup / Error</th>
                      <th className="py-2.5 px-2 text-right">R / PnL</th>
                      <th className="py-2.5 px-2 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredTrades.map((t) => {
                      const hasMistake =
                        t.mistakeTag && t.mistakeTag.toLowerCase() !== 'ninguno' && t.mistakeTag.trim() !== '';
                      const isRealTag = t.accountSource.startsWith('[Real]');
                      const isPropTag = t.accountSource.startsWith('[Fondeo]');
                      return (
                        <tr key={t.id} className="hover:bg-[#0d1117]/70 transition-colors">
                          <td className="py-3 px-2 font-mono text-zinc-400 whitespace-nowrap">
                            {extractCalendarDateStr(t.date)}
                          </td>
                          <td className="py-3 px-2 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 font-extrabold text-white">
                              {t.direction === 'LONG' ? (
                                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <ArrowDownRight className="w-3.5 h-3.5 text-rose-400" />
                              )}
                              <span>{t.pair}</span>
                            </div>
                          </td>
                          <td className="py-3 px-2">
                            <span
                              className={`text-xs font-medium ${
                                isRealTag
                                  ? 'text-emerald-300'
                                  : isPropTag
                                  ? 'text-violet-300'
                                  : 'text-zinc-300'
                              }`}
                            >
                              {t.accountSource}
                            </span>
                          </td>
                          <td className="py-3 px-2 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                            E: {t.entryPrice}
                            {t.stopLoss != null ? ` • SL: ${t.stopLoss}` : ''}
                            {t.takeProfit != null ? ` • TP: ${t.takeProfit}` : ''}
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex flex-wrap gap-1">
                              {t.setupTag && (
                                <span className="px-2 py-0.5 rounded bg-teal-950/60 text-teal-300 border border-teal-800/50 text-[10px]">
                                  {t.setupTag}
                                </span>
                              )}
                              {hasMistake && (
                                <span className="px-2 py-0.5 rounded bg-rose-950/60 text-rose-300 border border-rose-800/50 text-[10px]">
                                  {t.mistakeTag}
                                </span>
                              )}
                            </div>
                            {t.notes && (
                              <p className="text-[11px] text-zinc-500 mt-0.5 max-w-xs truncate" title={t.notes}>
                                {t.notes}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right font-mono whitespace-nowrap">
                            <div className={`font-black ${t.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {fmtUsd(t.pnlUsd, true)}
                            </div>
                            {t.rMultiple != null && (
                              <div className="text-[10px] text-zinc-400">
                                {t.rMultiple >= 0 ? `+${t.rMultiple}` : t.rMultiple}R
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditTrade(t)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTrade(t.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-zinc-500">
                No hay operaciones que coincidan con este filtro.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: ASSET (Cartera & Liquidez con Rendimiento APY) */}
      {isAssetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-[#161b22] border border-[#30363d] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                {editingAsset ? 'Editar Activo / Posición' : 'Nuevo Activo / Billetera'}
              </h3>
              <button onClick={() => setIsAssetModalOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAsset} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Nombre</label>
                <input
                  type="text"
                  required
                  value={assetForm.name}
                  onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                  placeholder="Ej: USDT Bitso, Mercado Pago FCI, Banco Galicia"
                  className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Tipo</label>
                  <select
                    value={assetForm.assetType}
                    onChange={(e) => setAssetForm({ ...assetForm, assetType: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  >
                    {ASSET_TYPE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Plataforma</label>
                  <input
                    type="text"
                    required
                    value={assetForm.platform}
                    onChange={(e) => setAssetForm({ ...assetForm, platform: e.target.value })}
                    placeholder="Bitso, Galicia, Mercado Pago..."
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Moneda</label>
                  <input
                    type="text"
                    required
                    value={assetForm.symbol}
                    onChange={(e) => setAssetForm({ ...assetForm, symbol: e.target.value })}
                    placeholder="USDT"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white uppercase"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Cantidad</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={assetForm.amount}
                    onChange={(e) => setAssetForm({ ...assetForm, amount: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Valor USD</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={assetForm.usdValue}
                    onChange={(e) => setAssetForm({ ...assetForm, usdValue: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Rendimiento</label>
                  <select
                    value={assetForm.yieldType}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAssetForm({
                        ...assetForm,
                        yieldType: next,
                        isInvested: next !== 'NONE' ? true : assetForm.isInvested,
                      });
                    }}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  >
                    {YIELD_TYPE_OPTIONS.map((y) => (
                      <option key={y.value} value={y.value}>
                        {y.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">APY Estimado (%)</label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={assetForm.apyPercent}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAssetForm({
                        ...assetForm,
                        apyPercent: val,
                        isInvested: Number(val) > 0 ? true : assetForm.isInvested,
                      });
                    }}
                    placeholder="Ej: 4.5 o 32"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Nota / Detalle</label>
                <input
                  type="text"
                  value={assetForm.apyOrNote}
                  onChange={(e) => setAssetForm({ ...assetForm, apyOrNote: e.target.value })}
                  placeholder="Ej: Staking flexible, Liquidez inmediata"
                  className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={assetForm.isInvested}
                  onChange={(e) => setAssetForm({ ...assetForm, isInvested: e.target.checked })}
                  className="rounded border-zinc-700"
                />
                <span className="text-zinc-200 font-semibold">
                  Capital generando rendimiento / invertido
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAssetModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Guardar Activo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CUENTA DE TRADING (REAL vs FONDEO) */}
      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#161b22] border border-[#30363d] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                {editingAccount ? 'Editar Cuenta de Trading' : 'Nueva Cuenta de Trading'}
              </h3>
              <button onClick={() => setIsAccountModalOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Toggle prominente: Cuenta Real vs Prop Firm */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0d1117] border border-zinc-800">
              <button
                type="button"
                onClick={() =>
                  setAccountForm((prev) => ({
                    ...prev,
                    accountType: 'REAL',
                    phase: 'LIVE_REAL',
                  }))
                }
                className={`py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  accountForm.accountType === 'REAL'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Cuenta Real (Capital Propio)
              </button>
              <button
                type="button"
                onClick={() =>
                  setAccountForm((prev) => ({
                    ...prev,
                    accountType: 'PROP_FIRM',
                    phase: prev.phase === 'LIVE_REAL' ? 'PHASE_1' : prev.phase,
                  }))
                }
                className={`py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  accountForm.accountType === 'PROP_FIRM'
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Cuenta de Fondeo (Prop Firm)
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="space-y-3 text-xs">
              {accountForm.accountType === 'REAL' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                        Nombre / Alias de Cuenta *
                      </label>
                      <input
                        type="text"
                        required
                        value={accountForm.firmName}
                        onChange={(e) => setAccountForm({ ...accountForm, firmName: e.target.value })}
                        placeholder="Ej: Binance Futuros, Cuenta Exness"
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                        Broker / Exchange *
                      </label>
                      <input
                        type="text"
                        required
                        list="broker-suggestions"
                        value={accountForm.brokerOrPlatform}
                        onChange={(e) => setAccountForm({ ...accountForm, brokerOrPlatform: e.target.value })}
                        placeholder="Bitso, Binance, Bybit, IBKR..."
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                      />
                      <datalist id="broker-suggestions">
                        {BROKER_SUGGESTIONS.map((b) => (
                          <option key={b} value={b} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Moneda</label>
                      <select
                        value={accountForm.currency}
                        onChange={(e) => setAccountForm({ ...accountForm, currency: e.target.value as any })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="USD">USD</option>
                        <option value="USDT">USDT</option>
                        <option value="ARS">ARS</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                        Depósito Inicial *
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={accountForm.initialDeposit}
                        onChange={(e) => setAccountForm({ ...accountForm, initialDeposit: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                        Balance Actual *
                      </label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={accountForm.currentBalance}
                        onChange={(e) => setAccountForm({ ...accountForm, currentBalance: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                  </div>

                  {modalEstimatedRoi !== null && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-700/40 flex items-center justify-between text-xs">
                      <span className="text-emerald-200 font-semibold">Rentabilidad sobre depósito inicial:</span>
                      <span
                        className={`font-mono font-black ${
                          modalEstimatedRoi >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {modalEstimatedRoi >= 0 ? '+' : ''}
                        {modalEstimatedRoi}% ROI
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">
                      Notas de Estrategia / Retiro
                    </label>
                    <input
                      type="text"
                      value={accountForm.payoutNotes}
                      onChange={(e) => setAccountForm({ ...accountForm, payoutNotes: e.target.value })}
                      placeholder="Ej: Swing BTC & ETH, riesgo 1% por trade"
                      className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Empresa Prop *</label>
                      <input
                        type="text"
                        required
                        value={accountForm.firmName}
                        onChange={(e) => setAccountForm({ ...accountForm, firmName: e.target.value })}
                        placeholder="FTMO, FundedNext, The5ers"
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Fase</label>
                      <select
                        value={accountForm.phase}
                        onChange={(e) => setAccountForm({ ...accountForm, phase: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                      >
                        {PROP_PHASE_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Tamaño (USD) *</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={accountForm.accountSize}
                        onChange={(e) => setAccountForm({ ...accountForm, accountSize: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Balance Actual *</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={accountForm.currentBalance}
                        onChange={(e) => setAccountForm({ ...accountForm, currentBalance: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Meta Profit (USD)</label>
                      <input
                        type="number"
                        step="any"
                        value={accountForm.profitTarget}
                        onChange={(e) => setAccountForm({ ...accountForm, profitTarget: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Max Drawdown (USD)</label>
                      <input
                        type="number"
                        step="any"
                        value={accountForm.maxDrawdown}
                        onChange={(e) => setAccountForm({ ...accountForm, maxDrawdown: e.target.value })}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Próxima Fecha de Retiro</label>
                    <input
                      type="date"
                      value={accountForm.nextPayoutDate}
                      onChange={(e) => setAccountForm({ ...accountForm, nextPayoutDate: e.target.value })}
                      className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Reglas de Retiro / Notas</label>
                    <input
                      type="text"
                      value={accountForm.payoutNotes}
                      onChange={(e) => setAccountForm({ ...accountForm, payoutNotes: e.target.value })}
                      placeholder="Ej: Cada 14 días, split 80/20"
                      className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAccountModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer disabled:opacity-50 ${
                    accountForm.accountType === 'REAL'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-violet-600 hover:bg-violet-500'
                  }`}
                >
                  {saving ? 'Guardando...' : 'Guardar Cuenta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TRADE LOG */}
      {isTradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-[#161b22] border border-[#30363d] p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                {editingTrade ? 'Editar Operación en Bitácora' : 'Registrar Trade en Bitácora'}
              </h3>
              <button onClick={() => setIsTradeModalOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTrade} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Fecha (ART)</label>
                  <input
                    type="date"
                    required
                    value={tradeForm.date}
                    onChange={(e) => setTradeForm({ ...tradeForm, date: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-2.5 py-2 text-white [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Activo / Par</label>
                  <input
                    type="text"
                    required
                    value={tradeForm.pair}
                    onChange={(e) => setTradeForm({ ...tradeForm, pair: e.target.value })}
                    placeholder="NQ, XAU/USD, BTC/USDT"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-2.5 py-2 text-white uppercase"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Dirección</label>
                  <select
                    value={tradeForm.direction}
                    onChange={(e) => setTradeForm({ ...tradeForm, direction: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-2.5 py-2 text-white"
                  >
                    <option value="LONG">LONG</option>
                    <option value="SHORT">SHORT</option>
                  </select>
                </div>
              </div>

              {/* Selector Inteligente de Cuenta utilizada (Real & Fondeo) */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase text-zinc-400 block">
                  Cuenta Utilizada
                </label>
                {allTradingAccounts.length > 0 && (
                  <select
                    value={tradeForm.accountId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const found = allTradingAccounts.find((a) => a.id === nextId);
                      setTradeForm((prev) => ({
                        ...prev,
                        accountId: nextId,
                        accountSource: found ? formatAccountOptionLabel(found) : prev.accountSource,
                      }));
                    }}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  >
                    {realAccounts.length > 0 && (
                      <optgroup label="Cuentas Reales (Capital Propio)">
                        {realAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {formatAccountOptionLabel(acc)} — {fmtUsd(acc.currentBalance, false, acc.currency)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {propFirmAccounts.length > 0 && (
                      <optgroup label="Cuentas de Fondeo (Prop Firms)">
                        {propFirmAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {formatAccountOptionLabel(acc)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="">Otra cuenta (ingreso manual)</option>
                  </select>
                )}

                {(!tradeForm.accountId || allTradingAccounts.length === 0) && (
                  <input
                    type="text"
                    required
                    value={tradeForm.accountSource}
                    onChange={(e) => setTradeForm({ ...tradeForm, accountSource: e.target.value })}
                    placeholder="Ej: [Real] Binance Futuros, [Fondeo] FTMO 50k"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                )}

                {!editingTrade && tradeForm.accountId && (
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tradeForm.syncAccountBalance}
                      onChange={(e) =>
                        setTradeForm({ ...tradeForm, syncAccountBalance: e.target.checked })
                      }
                      className="rounded border-zinc-700 accent-emerald-500"
                    />
                    <span>Actualizar balance actual de esta cuenta con el PnL de la operación</span>
                  </label>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Entrada</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={tradeForm.entryPrice}
                    onChange={(e) => setTradeForm({ ...tradeForm, entryPrice: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Stop Loss</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeForm.stopLoss}
                    onChange={(e) => setTradeForm({ ...tradeForm, stopLoss: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Take Profit</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeForm.takeProfit}
                    onChange={(e) => setTradeForm({ ...tradeForm, takeProfit: e.target.value })}
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-2.5 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">PnL Neto (USD)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={tradeForm.pnlUsd}
                    onChange={(e) => setTradeForm({ ...tradeForm, pnlUsd: e.target.value })}
                    placeholder="Ej: 450 o -180"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-bold uppercase text-zinc-400">R-Multiple</label>
                    <button
                      type="button"
                      onClick={handleAutoEstimateR}
                      className="text-[10px] text-teal-400 hover:text-teal-300 font-bold cursor-pointer"
                    >
                      Estimar R
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    value={tradeForm.rMultiple}
                    onChange={(e) => setTradeForm({ ...tradeForm, rMultiple: e.target.value })}
                    placeholder="Ej: 2.5 o -1"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Setup / Estrategia</label>
                  <input
                    type="text"
                    list="setup-suggestions"
                    value={tradeForm.setupTag}
                    onChange={(e) => setTradeForm({ ...tradeForm, setupTag: e.target.value })}
                    placeholder="Ej: Liquidity Sweep"
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                  <datalist id="setup-suggestions">
                    {SETUP_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Error Psicológico / Regla</label>
                  <input
                    type="text"
                    list="mistake-suggestions"
                    value={tradeForm.mistakeTag}
                    onChange={(e) => setTradeForm({ ...tradeForm, mistakeTag: e.target.value })}
                    placeholder="Ninguno, FOMO, Sin SL..."
                    className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                  />
                  <datalist id="mistake-suggestions">
                    {MISTAKE_SUGGESTIONS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-zinc-400 block mb-1">Notas / Aprendizaje</label>
                <textarea
                  rows={2}
                  value={tradeForm.notes}
                  onChange={(e) => setTradeForm({ ...tradeForm, notes: e.target.value })}
                  placeholder="Contexto de sesión, confluencias o aprendizaje para el próximo día..."
                  className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTradeModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#e50914] hover:bg-[#b80710] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Guardar Trade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CarteraPage;
