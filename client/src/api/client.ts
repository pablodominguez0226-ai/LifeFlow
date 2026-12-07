const API_BASE = '/api';

export function getScopedStorageKey(suffix: string): string {
  if (typeof window === 'undefined') return `lifeflow_${suffix}`;
  try {
    const cachedUser = localStorage.getItem('lifeflow_user');
    if (cachedUser) {
      const parsed = JSON.parse(cachedUser);
      if (parsed && parsed.id) {
        return `lifeflow_${parsed.id}_${suffix}`;
      }
    }
  } catch {
    // ignore
  }
  return `lifeflow_${suffix}`;
}

export function cleanResidualStorageExceptAuth(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key !== 'lifeflow_token' && key !== 'lifeflow_user') {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    console.warn('Error limpiando almacenamiento residual:', e);
  }
}

export function cleanOrphanStorage(activeUserId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('lifeflow_')) continue;
      if (!activeUserId) {
        // Logout o sin usuario: limpiar todo el almacenamiento local de LifeFlow
        keysToRemove.push(key);
      } else {
        // Si hay usuario activo, conservar solo token, sesión del usuario y claves prefijadas con su ID
        const isCoreAuthKey = key === 'lifeflow_token' || key === 'lifeflow_user';
        const isUserScopedKey = key.startsWith(`lifeflow_${activeUserId}_`);
        if (!isCoreAuthKey && !isUserScopedKey) {
          keysToRemove.push(key);
        }
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    console.warn('Error limpiando almacenamiento huérfano:', e);
  }
}

export function getStoredToken(): string | null {
  if (typeof window !== 'undefined') {
    const ls = localStorage.getItem('lifeflow_token');
    if (ls) return ls;
    const match = document.cookie.match(new RegExp('(^| )lifeflow_token=([^;]+)'));
    if (match) return decodeURIComponent(match[2]);
  }
  return null;
}

export function setStoredToken(token: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('lifeflow_token', token);
    document.cookie = `lifeflow_token=${encodeURIComponent(token)}; path=/; max-age=1296000; SameSite=Lax`;
  }
}

export function removeStoredToken(): void {
  if (typeof window !== 'undefined') {
    cleanOrphanStorage(null);
    localStorage.removeItem('lifeflow_token');
    localStorage.removeItem('lifeflow_user');
    document.cookie = 'lifeflow_token=; path=/; max-age=0; SameSite=Lax';
  }
}

// Global window.fetch interceptor for Authorization and 401 redirection
if (typeof window !== 'undefined' && !(window as any).__LIFEFLOW_FETCH_INTERCEPTOR__) {
  (window as any).__LIFEFLOW_FETCH_INTERCEPTOR__ = true;
  const rawFetch = window.fetch;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let modifiedInit = init;

    if (url.startsWith('/api') || url.includes('/api/')) {
      const token = localStorage.getItem('lifeflow_token');
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : {}));
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      modifiedInit = {
        ...init,
        headers,
      };
    }

    const response = await rawFetch(input, modifiedInit);

    if (response.status === 401 && (url.startsWith('/api') || url.includes('/api/')) && !url.includes('/auth/login')) {
      removeStoredToken();
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    return response;
  };
}

export async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = typeof window !== 'undefined' ? (localStorage.getItem('lifeflow_token') || getStoredToken()) : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    if (res.status === 401 && !endpoint.includes('/auth/login')) {
      removeStoredToken();
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    const errorData = await res.json().catch(() => ({ error: 'Error desconocido en la red' }));
    throw new Error(errorData.error || `HTTP ${res.status}`);
  }

  return res.json();
}

export interface HabitLast7Day {
  date: string;
  dayOfWeek: number;
  isTarget: boolean;
  completed: boolean;
  isFrozen: boolean;
}

export interface HabitItem {
  id: string;
  userId?: string;
  key: string;
  name: string;
  category: string;
  frequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM';
  targetDays: number[];
  preferredTime?: string | null;
  durationMinutes: number;
  streakDays: number;
  currentStreak: number;
  completedToday: boolean;
  frozenToday?: boolean;
  last7Days?: HabitLast7Day[];
  hasFixedRoutine?: boolean;
  createdAt?: string;
}

export interface CustomFieldDefinition {
  key: string;
  label: string;
  type: 'TEXT' | 'NUMBER' | 'DATE' | 'NOTE' | 'CHECKBOX';
  required?: boolean;
}

export interface CustomModule {
  id: string;
  userId: string;
  name: string;
  icon: string;
  color: string;
  schemaJson: string;
  items?: CustomModuleItem[];
  _count?: { items: number };
  createdAt: string;
  updatedAt: string;
}

export interface CustomModuleItem {
  id: string;
  moduleId: string;
  userId: string;
  dataJson: string;
  dueDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleRequest {
  id: string;
  userId: string;
  title: string;
  description: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  adminReply?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string | null;
    email: string;
    plan: string;
  };
}

export interface WalletAsset {
  id: string;
  userId: string;
  name: string;
  assetType: 'CRYPTO' | 'BANK' | 'WALLET' | 'INVESTMENT' | string;
  symbol: string;
  amount: number;
  usdValue: number;
  platform: string;
  isInvested: boolean;
  apyPercent?: number | null;
  yieldType?: 'NONE' | 'STAKING' | 'FCI_RENDIMIENTO' | 'FLEXIBLE' | string | null;
  apyOrNote?: string | null;
  updatedAt: string;
}

export interface PropAccount {
  id: string;
  userId: string;
  accountType?: 'REAL' | 'PROP_FIRM' | string;
  firmName: string;
  brokerOrPlatform?: string | null;
  initialDeposit?: number | null;
  currency?: 'USD' | 'USDT' | 'ARS' | string;
  accountSize: number;
  currentBalance: number;
  phase?: 'PHASE_1' | 'PHASE_2' | 'FUNDED' | 'BREACHED' | 'LIVE_REAL' | string | null;
  profitTarget?: number | null;
  maxDrawdown?: number | null;
  nextPayoutDate?: string | null;
  nextPayoutDateStr?: string | null;
  daysUntilPayout?: number | null;
  pnlUsd?: number;
  pnlPct?: number;
  roiPct?: number;
  progressToTargetPct?: number | null;
  drawdownRemainingUsd?: number | null;
  payoutNotes?: string | null;
  tradesCount?: number;
  tradesNetPnlUsd?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TradeLog {
  id: string;
  userId: string;
  accountId?: string | null;
  date: string;
  pair: string;
  direction: 'LONG' | 'SHORT' | string;
  accountSource: string;
  entryPrice: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
  pnlUsd: number;
  rMultiple?: number | null;
  setupTag?: string | null;
  mistakeTag?: string | null;
  notes?: string | null;
  syncAccountBalance?: boolean;
}

export interface FinanceOverview {
  realNetWorthUsd?: number;
  propFundedCapitalUsd?: number;
  realTradingRoi?: number;
  yieldingAssetsUsd?: number;
  portfolio: {
    totalNetWorthUsd: number;
    realNetWorthUsd?: number;
    assetsNetWorthUsd?: number;
    availableLiquidityUsd: number;
    investedCapitalUsd: number;
    yieldingAssetsUsd?: number;
    avgYieldApy?: number;
    realTradingCapitalUsd?: number;
    realTradingInitialDepositUsd?: number;
    realTradingPnlUsd?: number;
    realTradingRoi?: number;
    byAssetType: Record<string, number>;
  };
  realAccountsSummary?: {
    count: number;
    activeCount: number;
    totalBalanceUsd: number;
    totalInitialDepositUsd: number;
    totalPnlUsd: number;
    roiPct: number;
  };
  propSummary: {
    activeCount: number;
    totalFundingUsd: number;
    propFundedCapitalUsd?: number;
    totalEquityUsd: number;
    totalPnlUsd: number;
    nextPayout: PropAccount | null;
    upcomingPayouts: PropAccount[];
  };
  tradingMetrics: {
    totalTrades: number;
    winsCount: number;
    lossesCount: number;
    breakevensCount: number;
    winRate: number;
    netPnlUsd: number;
    grossProfitUsd: number;
    grossLossUsd: number;
    profitFactor: number;
    avgRMultiple: number;
    expectancyUsd: number;
    avgWinUsd: number;
    avgLossUsd: number;
    disciplineScore: number;
    bestSetup: { setupTag: string; count: number; wins: number; winRate: number; netPnlUsd: number; avgR: number | null } | null;
    topMistake: { mistakeTag: string; count: number; netPnlUsd: number } | null;
    setupBreakdown: Array<{ setupTag: string; count: number; wins: number; winRate: number; netPnlUsd: number; avgR: number | null }>;
    mistakeBreakdown: Array<{ mistakeTag: string; count: number; netPnlUsd: number }>;
    equityCurve: Array<{ id: string; date: string; pair: string; pnlUsd: number; cumPnlUsd: number }>;
  };
  assets: WalletAsset[];
  realAccounts?: PropAccount[];
  propFirmAccounts?: PropAccount[];
  propAccounts: PropAccount[];
  trades: TradeLog[];
}

export const api = {
  // Auth
  login: async (credentials: { email: string; password: string }) => {
    const res = await fetchApi<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    if (res.token) {
      setStoredToken(res.token);
    }
    if (res.user?.id) {
      cleanOrphanStorage(res.user.id);
    }
    return res;
  },
  register: async (data: { name: string; email: string; password: string }) => {
    const res = await fetchApi<{ token: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res.token) {
      setStoredToken(res.token);
    }
    if (res.user?.id) {
      cleanOrphanStorage(res.user.id);
    }
    return res;
  },
  googleAuth: async (tokenOrCredential: string) => {
    const res = await fetchApi<{ token: string; user: any }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: tokenOrCredential, token: tokenOrCredential }),
    });
    if (res.token) {
      setStoredToken(res.token);
    }
    if (res.user?.id) {
      cleanOrphanStorage(res.user.id);
    }
    return res;
  },
  createCheckoutSession: async () => {
    return fetchApi<{ checkoutUrl: string; sessionId?: string; isDevMode?: boolean }>('/billing/checkout', {
      method: 'POST',
    });
  },
  getBillingStatus: async () => {
    return fetchApi<{ plan: string; subscription?: any }>('/billing/status');
  },
  getPaymentConfig: () =>
    fetchApi<{
      BANK_TRANSFER: { amountUsd: number; cbu: string; currency: string; instructions: string };
      CRYPTO_USDT_TRC20: { amountUsd: number; discountNote: string; token: string; network: string; walletAddress: string; instructions: string };
    }>('/billing/config'),
  submitPaymentReceipt: (data: { method: 'BANK_TRANSFER' | 'CRYPTO_USDT_TRC20'; reference: string }) =>
    fetchApi<{ success: boolean; payment: any }>('/billing/submit', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getMyPayments: () => fetchApi<any[]>('/billing/my-payments'),
  devActivatePro: async () => {
    const res = await fetchApi<{ success: boolean; user: any }>('/billing/dev-activate', {
      method: 'POST',
    });
    return res;
  },
  getMe: () => fetchApi<{ user: any }>('/auth/me'),
  logout: () => removeStoredToken(),
  getToken: getStoredToken,
  // Dashboard
  getDashboard: (date: string = new Date().toISOString()) =>
    fetchApi<any>(`/dashboard?date=${encodeURIComponent(date)}`),

  // Calendar & Weekly Plan
  getCurrentWeek: () =>
    fetchApi<{ slots: any[]; weeklySlots?: any[]; weeklyPlanId: string | null }>('/planner/current-week'),
  getCalendar: (start?: string, end?: string) =>
    fetchApi<any>(
      `/calendar?start=${encodeURIComponent(start || '')}&end=${encodeURIComponent(end || '')}`
    ),
  createBlock: (data: any) =>
    fetchApi<any>('/calendar/block', { method: 'POST', body: JSON.stringify(data) }),
  updateBlock: (id: string, data: any) =>
    fetchApi<any>(`/calendar/block/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteBlock: (id: string) =>
    fetchApi<any>(`/calendar/block/${id}`, { method: 'DELETE' }),

  // Recurring Rules (Horarios Fijos / Cursadas recurrentes)
  getRecurringRules: () => fetchApi<any[]>('/recurring-rules'),
  createRecurringRule: (data: any) =>
    fetchApi<any>('/recurring-rules', { method: 'POST', body: JSON.stringify(data) }),
  updateRecurringRule: (id: string, data: any) =>
    fetchApi<any>(`/recurring-rules/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteRecurringRule: (id: string) =>
    fetchApi<any>(`/recurring-rules/${id}`, { method: 'DELETE' }),

  // Subjects & Academic
  getSubjects: (date: string = new Date().toISOString()) =>
    fetchApi<any[]>(`/subjects?date=${encodeURIComponent(date)}`),
  getAcademicSubjects: () => fetchApi<any[]>('/academic/subjects'),
  saveAcademicSyllabus: (data: { subjectName: string; syllabus: Array<{ id: number; title: string; completed: boolean }> }) =>
    fetchApi<any>('/academic/syllabus', { method: 'PUT', body: JSON.stringify(data) }),
  getSubjectById: (id: string) => fetchApi<any>(`/subjects/${id}`),
  createSubject: (data: any) =>
    fetchApi<any>('/subjects', { method: 'POST', body: JSON.stringify(data) }),
  createAcademicSubject: (data: any) =>
    fetchApi<any>('/academic/subject', { method: 'POST', body: JSON.stringify(data) }),
  updateAcademicSubject: (data: { originalName: string; name: string; schedules?: any[] }) =>
    fetchApi<any>('/academic/subject', { method: 'PATCH', body: JSON.stringify(data) }),
  deleteAcademicSubject: (name: string) =>
    fetchApi<any>(`/academic/subject?name=${encodeURIComponent(name)}`, { method: 'DELETE' }),
  updateSubject: (id: string, data: any) =>
    fetchApi<any>(`/subjects/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteSubject: (id: string) =>
    fetchApi<any>(`/subjects/${id}`, { method: 'DELETE' }),
  getExams: (date: string = new Date().toISOString()) =>
    fetchApi<any[]>(`/exams?date=${encodeURIComponent(date)}`),
  createExam: (data: any) =>
    fetchApi<any>('/exams', { method: 'POST', body: JSON.stringify(data) }),
  updateExam: (id: string, data: any) =>
    fetchApi<any>(`/exams/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteExam: (id: string) =>
    fetchApi<any>(`/exams/${id}`, { method: 'DELETE' }),
  getTasks: (subjectId?: string) =>
    fetchApi<any[]>(`/tasks${subjectId ? `?subjectId=${subjectId}` : ''}`),
  createTask: (data: any) =>
    fetchApi<any>('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateTask: (id: string, data: any) =>
    fetchApi<any>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTask: (id: string) => fetchApi<any>(`/tasks/${id}`, { method: 'DELETE' }),
  // Academic Units & Topics (Hierarchical Spaced Repetition)
  createUnit: (subjectId: string, data: { title: string; unitNumber?: number }) =>
    fetchApi<any>(`/subjects/${subjectId}/units`, { method: 'POST', body: JSON.stringify(data) }),
  getUnits: (subjectId: string) => fetchApi<any[]>(`/subjects/${subjectId}/units`),
  deleteUnit: (unitId: string) => fetchApi<any>(`/units/${unitId}`, { method: 'DELETE' }),
  createTopic: (unitId: string, data: { title: string; status?: string }) =>
    fetchApi<any>(`/units/${unitId}/topics`, { method: 'POST', body: JSON.stringify(data) }),
  updateTopic: (topicId: string, data: any) =>
    fetchApi<any>(`/topics/${topicId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTopic: (topicId: string) => fetchApi<any>(`/topics/${topicId}`, { method: 'DELETE' }),
  recordStudySession: (topicId: string, options?: { force?: boolean; action?: string }) =>
    fetchApi<any>(`/topics/${topicId}/study-session`, { method: 'POST', body: JSON.stringify(options || {}) }),
  getGuidedStudy: () => fetchApi<any>('/academic/guided-study'),
  updateTopicStatus: (id: string, status: string) =>
    fetchApi<any>(`/topics/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  logFocusSession: (subjectId: string, data: { minutes: number; taskId?: string; examId?: string; notes?: string }) =>
    fetchApi<any>(`/subjects/${subjectId}/log-focus-session`, { method: 'POST', body: JSON.stringify(data) }),

  // Planning Engine
  generateWeek: (options: { mondayDate?: string; enableRugby?: boolean; enableMarket?: boolean; gymSessionsTarget?: number }) =>
    fetchApi<any>('/planning/generate-week', { method: 'POST', body: JSON.stringify(options) }),
  applyWeek: (proposal: any) =>
    fetchApi<any>('/planning/apply-week', { method: 'POST', body: JSON.stringify({ proposal }) }),
  planDay: (date: string = new Date().toISOString()) =>
    fetchApi<any>('/planning/plan-day', { method: 'POST', body: JSON.stringify({ date }) }),
  replanTask: (taskId: string, date: string = new Date().toISOString()) =>
    fetchApi<any>('/planning/replan', { method: 'POST', body: JSON.stringify({ taskId, date }) }),

  // Habits & Health
  getHabits: () => fetchApi<HabitItem[]>('/habits'),
  createHabit: (data: {
    name: string;
    category: string;
    frequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM';
    targetDays: number[];
    preferredTime?: string | null;
    durationMinutes?: number;
  }) =>
    fetchApi<HabitItem>('/habits', { method: 'POST', body: JSON.stringify(data) }),
  updateHabit: (
    id: string,
    data: Partial<{
      name: string;
      category: string;
      frequency: 'DAILY' | 'WEEKDAYS' | 'CUSTOM';
      targetDays: number[];
      preferredTime: string | null;
      durationMinutes: number;
    }>
  ) =>
    fetchApi<HabitItem>(`/habits/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteHabit: (id: string, removeFromPlanner: boolean = false) =>
    fetchApi<{ success: boolean; deletedId: string; removedRoutinesCount?: number }>(
      `/habits/${id}${removeFromPlanner ? '?removeFromPlanner=true' : ''}`,
      { method: 'DELETE' }
    ),
  toggleHabitById: (id: string, date?: string) =>
    fetchApi<any>(`/habits/${id}/toggle`, {
      method: 'POST',
      body: JSON.stringify(date ? { date } : {}),
    }),
  getRoutines: () => fetchApi<any[]>('/routines'),
  createRoutine: (data: { title: string; category?: string; dayOfWeek: number; startTime: string; endTime: string; isFlexible?: boolean }) =>
    fetchApi<any>('/routines', { method: 'POST', body: JSON.stringify(data) }),
  deleteRoutine: (id: string) =>
    fetchApi<any>(`/routines/${id}`, { method: 'DELETE' }),
  toggleHabitDay: (id: string, date: string) =>
    fetchApi<any>(`/habits/${id}/toggle-date`, { method: 'PATCH', body: JSON.stringify({ date }) }),
  toggleHabit: (id: string, increment: boolean) =>
    fetchApi<any>(`/habits/${id}/toggle`, { method: 'PATCH', body: JSON.stringify({ increment }) }),
  createCheckin: (data: any) =>
    fetchApi<any>('/checkin', { method: 'POST', body: JSON.stringify(data) }),
  getCheckinHistory: () => fetchApi<any[]>('/checkin/history'),
  getPriorityTasks: (date?: string) =>
    fetchApi<any>(`/checkin/priority-tasks${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  togglePriorityTask: (taskId: string, completed?: boolean) =>
    fetchApi<any>(`/checkin/priority-tasks/${taskId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    }),
  addPriorityTask: (text: string) =>
    fetchApi<any>('/checkin/priority-tasks', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  deletePriorityTask: (taskId: string) =>
    fetchApi<any>(`/checkin/priority-tasks/${taskId}`, {
      method: 'DELETE',
    }),
  processFreeformJournal: (text: string, date?: string) =>
    fetchApi<any>('/journal/process-freeform', {
      method: 'POST',
      body: JSON.stringify({ text, date }),
    }),

  // Books & Reading
  getBooks: () => fetchApi<any[]>('/books'),
  createBook: (data: any) =>
    fetchApi<any>('/books', { method: 'POST', body: JSON.stringify(data) }),
  updateBook: (id: string, data: any) =>
    fetchApi<any>(`/books/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  startReadingBook: (id: string) =>
    fetchApi<any>(`/books/${id}/start`, { method: 'PATCH' }),
  deleteBook: (id: string) =>
    fetchApi<any>(`/books/${id}`, { method: 'DELETE' }),
  addBookNote: (bookId: string, data: { content: string; chapter?: string; page?: number }) =>
    fetchApi<any>(`/books/${bookId}/notes`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getBookNotes: (bookId: string) => fetchApi<any[]>(`/books/${bookId}/notes`),
  deleteBookNote: (noteId: string) =>
    fetchApi<any>(`/books/notes/${noteId}`, { method: 'DELETE' }),


  // Recommendations & Stats
  getRecommendations: () => fetchApi<any[]>('/recommendations'),
  dismissRecommendation: (id: string) =>
    fetchApi<any>(`/recommendations/${id}/dismiss`, { method: 'PATCH' }),
  getStatistics: (date: string = new Date().toISOString()) =>
    fetchApi<any>(`/statistics?date=${encodeURIComponent(date)}`),

  // AI Copilot
  getDailyBriefing: (date: string = new Date().toISOString()) =>
    fetchApi<any>(`/ai/daily-briefing?date=${encodeURIComponent(date)}`),

  // Phase 2 / 3 / 4 Endpoints
  getDashboardData: () => fetchApi<any>('/dashboard'),
  getPlannerSummary: () => fetchApi<any>('/planner/summary'),
  getPlannerPreCheck: (startDate?: string) =>
    fetchApi<any>(`/planner/pre-check${startDate ? `?startDate=${encodeURIComponent(startDate)}` : ''}`),
  generateWeeklyPlanner: (data?: any) => {
    const body = typeof data === 'string' ? { startDate: data } : (data || {});
    return fetchApi<any>('/planner/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  saveGuidedWeek: (data: { blocks: any[]; startDate?: string }) =>
    fetchApi<any>('/planner/save-guided-week', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  copyPlannerBlocks: (data: { sourceDay: number; targetDays: number[]; replaceExisting?: boolean }) =>
    fetchApi<any>('/planner/copy-blocks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  toggleHabitAtomic: (habitKey: string, date?: string) =>
    fetchApi<any>('/habits/toggle', {
      method: 'POST',
      body: JSON.stringify({ habitKey, date }),
    }),
  getHabitsOverview: () => fetchApi<any>('/habits/overview'),
  getHabitsHeatmap: (days = 180) => fetchApi<any[]>(`/habits/heatmap?days=${days}`),
  freezeStreakDay: (data: { date: string; reason?: string }) =>
    fetchApi<any>('/habits/freeze', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getBooksOverview: () => fetchApi<any>('/books/overview'),
  createBookQueued: (data: { title: string; author: string; totalPages: number; category?: string; dailyTargetMin?: number; status?: string }) =>
    fetchApi<any>('/books', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateBookStatusOrPages: (id: string, data: { currentPage?: number; status?: string }) =>
    fetchApi<any>(`/books/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Admin Payments & Users
  getAdminPayments: () => fetchApi<any[]>('/admin/payments'),
  approvePayment: (paymentId: string) =>
    fetchApi<any>(`/admin/payments/${paymentId}/approve`, { method: 'POST' }),
  toggleUserPlan: (userId: string, action: 'ACTIVATE' | 'REVOKE') =>
    fetchApi<any>(`/admin/users/${userId}/plan-action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  // Onboarding
  completeOnboarding: (data: { loadStarterPack: boolean }) =>
    fetchApi<{ ok: boolean; hasCompletedOnboarding: boolean; starterPackLoaded?: boolean }>('/auth/onboarding', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // AI Onboarding & BYOK
  getAiSettings: () =>
    fetchApi<{
      provider: string | null;
      hasCustomKey: boolean;
      maskedKey: string | null;
      freeGenerationsLeft: number;
      freeGenerationsUsed: number;
      profileContext: string | null;
      workDescription?: string | null;
      hobbies?: string | null;
      enabledModules?: string | string[];
    }>('/ai/settings'),
  updateAiSettings: (data: { provider: string | null; apiKey: string | null }) =>
    fetchApi<{ success: boolean; provider: string | null; hasCustomKey: boolean }>('/ai/settings', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  generateOnboardingPlan: (data: {
    workTypes?: string[];
    workDetail?: string;
    hobbyTags?: string[];
    hobbyDetail?: string;
    mainGoal?: string;
    roleTags?: string[];
    goalsText?: string;
  }) =>
    fetchApi<{
      mode: 'CUSTOM_KEY' | 'FREE_TIER';
      enabledModules: string[];
      welcomeSummary: string;
      welcomeTip?: string;
      suggestedHabits: Array<{ name: string; frequency: string; category: string; reason?: string }>;
      suggestedTasks: Array<{ title: string; system: string; priority: string }>;
      suggestedWeeklyBlocks: Array<{ title: string; dayOfWeek: number; startTime: string; endTime: string; category: string }>;
      tips: string[];
      productivityTips?: string[];
    }>('/ai/onboarding-plan', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  applyAiPlan: (data: {
    workDescription?: string;
    hobbies?: string;
    enabledModules?: string[];
    habits?: any[];
    tasks?: any[];
    weeklyBlocks?: any[];
    subjects?: any[];
    books?: any[];
  }) =>
    fetchApi<{
      success: boolean;
      user?: any;
      habitsCreated: number;
      tasksCreated: number;
      blocksCreated?: number;
      subjectsCreated?: number;
      booksCreated?: number;
    }>('/ai/apply-plan', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  resetOnboarding: () =>
    fetchApi<{
      success: boolean;
      user?: any;
    }>('/auth/reset-onboarding', {
      method: 'POST',
    }),
  updateUserModules: (enabledModules: string[]) =>
    fetchApi<{
      success: boolean;
      user: any;
      enabledModules: string[];
    }>('/user/modules', {
      method: 'PATCH',
      body: JSON.stringify({ enabledModules }),
    }),

  // Constructor de Módulos Personalizados
  getCustomModules: () => fetchApi<CustomModule[]>('/custom-modules'),
  getCustomModule: (id: string) => fetchApi<CustomModule & { items: CustomModuleItem[] }>(`/custom-modules/${id}`),
  createCustomModule: (data: { name: string; icon?: string; color?: string; schemaJson: string | CustomFieldDefinition[] }) =>
    fetchApi<CustomModule>('/custom-modules', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCustomModule: (id: string, data: Partial<{ name: string; icon: string; color: string; schemaJson: string | CustomFieldDefinition[] }>) =>
    fetchApi<CustomModule>(`/custom-modules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteCustomModule: (id: string) =>
    fetchApi<{ success: boolean; message: string }>(`/custom-modules/${id}`, {
      method: 'DELETE',
    }),

  // Elementos de Módulos Personalizados
  addCustomModuleItem: (moduleId: string, data: { dataJson: string | Record<string, any>; dueDate?: string | null }) =>
    fetchApi<CustomModuleItem>(`/custom-modules/${moduleId}/items`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCustomModuleItem: (moduleId: string, itemId: string, data: { dataJson?: string | Record<string, any>; dueDate?: string | null }) =>
    fetchApi<CustomModuleItem>(`/custom-modules/${moduleId}/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteCustomModuleItem: (moduleId: string, itemId: string) =>
    fetchApi<{ success: boolean; message: string }>(`/custom-modules/${moduleId}/items/${itemId}`, {
      method: 'DELETE',
    }),

  // Solicitudes de Módulos al Administrador
  createModuleRequest: (data: { title: string; description: string }) =>
    fetchApi<ModuleRequest>('/module-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getMyModuleRequests: () => fetchApi<ModuleRequest[]>('/module-requests/my'),
  getAdminModuleRequests: () => fetchApi<ModuleRequest[]>('/admin/module-requests'),
  updateAdminModuleRequest: (id: string, data: { status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED'; adminReply?: string | null }) =>
    fetchApi<ModuleRequest>(`/admin/module-requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Módulo Cartera, Inversiones & Trading (Finance)
  getFinanceOverview: () => fetchApi<FinanceOverview>('/finance/overview'),
  createWalletAsset: (data: Partial<WalletAsset>) =>
    fetchApi<WalletAsset>('/finance/assets', { method: 'POST', body: JSON.stringify(data) }),
  updateWalletAsset: (id: string, data: Partial<WalletAsset>) =>
    fetchApi<WalletAsset>(`/finance/assets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteWalletAsset: (id: string) =>
    fetchApi<{ success: boolean }>(`/finance/assets/${id}`, { method: 'DELETE' }),

  createPropAccount: (data: Partial<PropAccount>) =>
    fetchApi<PropAccount>('/finance/prop-accounts', { method: 'POST', body: JSON.stringify(data) }),
  updatePropAccount: (id: string, data: Partial<PropAccount>) =>
    fetchApi<PropAccount>(`/finance/prop-accounts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deletePropAccount: (id: string) =>
    fetchApi<{ success: boolean }>(`/finance/prop-accounts/${id}`, { method: 'DELETE' }),

  createTradeLog: (data: Partial<TradeLog>) =>
    fetchApi<TradeLog>('/finance/trades', { method: 'POST', body: JSON.stringify(data) }),
  updateTradeLog: (id: string, data: Partial<TradeLog>) =>
    fetchApi<TradeLog>(`/finance/trades/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteTradeLog: (id: string) =>
    fetchApi<{ success: boolean }>(`/finance/trades/${id}`, { method: 'DELETE' }),
};
