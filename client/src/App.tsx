import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardView } from './components/dashboard/DashboardView';
import { CalendarView } from './components/calendar/CalendarView';
import { AcademicView } from './components/academic/AcademicView';
import { SportsView } from './components/sports/SportsView';
import { HabitsView } from './components/habits/HabitsView';
import { ReadingView } from './components/reading/ReadingView';
import { StatsView } from './components/stats/StatsView';
import { MobilePage } from './pages/mobile';
import { AcademicoPage } from './pages/academico';
import { CarteraPage } from './pages/cartera';
import { LoginPage } from './pages/login';
import { RegisterPage } from './pages/auth/RegisterPage';
import { SubscriptionPage } from './pages/subscription/SubscriptionPage';
import { AdminSubscriptionsPage } from './pages/admin/AdminSubscriptionsPage';

import { WeeklyGeneratorModal } from './components/planning/WeeklyGeneratorModal';
import { DailyPlanModal } from './components/planning/DailyPlanModal';
import { ReplanModal } from './components/planning/ReplanModal';
import { NewActivityModal } from './components/planning/NewActivityModal';
import { RecurringRulesModal } from './components/planning/RecurringRulesModal';
import { SyncCalendarModal } from './components/calendar/SyncCalendarModal';
import { OnboardingTour } from './components/OnboardingTour';
import { AiOnboardingWizard } from './components/AiOnboardingWizard';
import { WorkspaceSetupWizard } from './components/WorkspaceSetupWizard';
import { ActiveModulesPanel } from './components/settings/ActiveModulesPanel';
import { CustomModuleBuilderModal } from './components/custom-modules/CustomModuleBuilderModal';
import { CustomModuleView } from './components/custom-modules/CustomModuleView';
import { ModuleRequestModal } from './components/custom-modules/ModuleRequestModal';
import {
  LayoutDashboard,
  Calendar,
  Heart,
  BookOpen,
  GraduationCap,
  Smartphone,
  Sparkles,
  RotateCcw,
  Plus,
  Layers,
  MessageSquare,
  Wallet,
} from 'lucide-react';
import { api, getStoredToken, cleanOrphanStorage, cleanResidualStorageExceptAuth, type CustomModule } from './api/client';

export function App() {
  const [currentUser, setCurrentUser] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('lifeflow_user');
      if (cached) {
        try {
          return JSON.parse(cached);
        } catch {
          localStorage.removeItem('lifeflow_user');
        }
      }
    }
    return null;
  });

  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const resolveTabFromPath = (path: string): string => {
    if (path.startsWith('/login')) return 'login';
    if (path.startsWith('/registro') || path.startsWith('/register')) return 'register';
    if (path.startsWith('/admin/suscripciones') || path.startsWith('/admin')) return 'admin-subscriptions';
    if (path.startsWith('/suscripcion') || path.startsWith('/subscription')) return 'subscription';
    if (path.startsWith('/mobile')) return 'mobile';
    if (path.startsWith('/academico') || path.startsWith('/academic')) return 'academic';
    if (path.startsWith('/calendario') || path.startsWith('/calendar')) return 'calendar';
    if (path.startsWith('/habitos') || path.startsWith('/habits')) return 'habits';
    if (path.startsWith('/lectura') || path.startsWith('/readings') || path.startsWith('/reading')) return 'readings';
    if (path.startsWith('/cartera') || path.startsWith('/finanzas') || path.startsWith('/trading')) return 'cartera';
    return 'dashboard';
  };

  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const token = getStoredToken();
      const path = window.location.pathname;
      if (!token && !path.startsWith('/login') && !path.startsWith('/registro') && !path.startsWith('/register')) {
        return 'login';
      }
      return resolveTabFromPath(path);
    }
    return 'dashboard';
  });

  // Fetch authenticated user profile on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCurrentUser(null);
      setAuthLoading(false);
      return;
    }

    api.getMe()
      .then((res) => {
        if (res && res.user) {
          setCurrentUser(res.user);
          localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
          cleanOrphanStorage(res.user.id);
        }
      })
      .catch((err) => {
        console.warn('Usuario no autenticado o sesión previa expirada:', err.message);
        api.logout();
        localStorage.removeItem('lifeflow_token');
        localStorage.removeItem('lifeflow_user');
        setCurrentUser(null);
      })
      .finally(() => {
        setAuthLoading(false);
      });
  }, []);

  // Popstate sync
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      setCurrentTab(resolveTabFromPath(path));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectTab = (tab: string) => {
    setCurrentTab(tab);
    if (typeof window !== 'undefined') {
      if (tab === 'login') {
        window.history.pushState({}, '', '/login');
      } else if (tab === 'register') {
        window.history.pushState({}, '', '/registro');
      } else if (tab === 'admin-subscriptions') {
        window.history.pushState({}, '', '/admin/suscripciones');
      } else if (tab === 'subscription') {
        window.history.pushState({}, '', '/suscripcion');
      } else if (tab === 'mobile') {
        window.history.pushState({}, '', '/mobile');
      } else if (tab === 'academic') {
        window.history.pushState({}, '', '/academico');
      } else if (tab === 'calendar') {
        window.history.pushState({}, '', '/calendario');
      } else if (tab === 'habits') {
        window.history.pushState({}, '', '/habitos');
      } else if (tab === 'readings') {
        window.history.pushState({}, '', '/lectura');
      } else if (tab === 'cartera') {
        window.history.pushState({}, '', '/cartera');
      } else {
        window.history.pushState({}, '', '/');
      }
    }
  };

  // Guardián de Sesión Reactivo
  useEffect(() => {
    if (authLoading) return;

    const token = getStoredToken();
    const isPublicRoute = currentTab === 'login' || currentTab === 'register';

    // 1. Sin token -> Redirigir a /login
    if (!token && !isPublicRoute) {
      handleSelectTab('login');
      return;
    }

    // 2. Con token en /login o /registro -> Redirigir a /dashboard
    if (token && isPublicRoute) {
      handleSelectTab('dashboard');
      return;
    }

    // 3. Ruta de admin restringida exclusivamente a pablodominguez0226@gmail.com / ADMIN
    if (currentTab === 'admin-subscriptions') {
      const isUserAdmin = currentUser?.email === 'pablodominguez0226@gmail.com' || currentUser?.role === 'ADMIN';
      if (!isUserAdmin) {
        handleSelectTab('dashboard');
        return;
      }
    }
  }, [authLoading, currentTab, currentUser]);

  const handleAuthSuccess = (user: any) => {
    setCurrentUser(user);
    if (user?.id) {
      cleanOrphanStorage(user.id);
    }
    handleSelectTab('dashboard');
  };

  const handleLogout = () => {
    api.logout();
    cleanOrphanStorage(null);
    localStorage.clear();
    setCurrentUser(null);
    handleSelectTab('login');
  };

  // Modal control states
  const [isWeeklyGenOpen, setIsWeeklyGenOpen] = useState(false);
  const [weeklyRitualMode, setWeeklyRitualMode] = useState(false);
  const [weeklyInitialStartDate, setWeeklyInitialStartDate] = useState<string | undefined>(undefined);
  const [isDailyPlanOpen, setIsDailyPlanOpen] = useState(false);
  const [isNewActivityOpen, setIsNewActivityOpen] = useState(false);
  const [isRecurringRulesOpen, setIsRecurringRulesOpen] = useState(false);
  const [isNewSubjectOpen, setIsNewSubjectOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isOnboardingTourOpen, setIsOnboardingTourOpen] = useState(false);
  const [isAiWizardOpen, setIsAiWizardOpen] = useState(false);
  const [isWorkspaceWizardOpen, setIsWorkspaceWizardOpen] = useState(false);
  const [replanTaskId, setReplanTaskId] = useState<string | null>(null);

  // Módulos personalizados y solicitudes
  const [customModules, setCustomModules] = useState<CustomModule[]>([]);
  const [isModuleBuilderOpen, setIsModuleBuilderOpen] = useState(false);
  const [editingCustomModule, setEditingCustomModule] = useState<CustomModule | null>(null);
  const [isModuleRequestOpen, setIsModuleRequestOpen] = useState(false);

  // Módulos activos del usuario
  const userModules: string[] = React.useMemo(() => {
    if (!currentUser?.enabledModules) return ['HABITS', 'TASKS', 'PLANNER', 'WORK'];
    if (Array.isArray(currentUser.enabledModules)) return currentUser.enabledModules;
    try {
      return JSON.parse(currentUser.enabledModules);
    } catch {
      return ['HABITS', 'TASKS', 'PLANNER', 'WORK'];
    }
  }, [currentUser?.enabledModules]);

  const hasAcademic = userModules.includes('ACADEMIC');

  // Auto-mostrar Wizard si el usuario no ha completado el onboarding y limpiar caché residual
  useEffect(() => {
    if (currentUser && currentUser.hasCompletedOnboarding === false) {
      cleanResidualStorageExceptAuth();
      setIsWorkspaceWizardOpen(true);
    }
  }, [currentUser?.hasCompletedOnboarding]);

  // Key to force re-render/refetch across views on mutation
  const [refreshKey, setRefreshKey] = useState(0);

  const handleDataChange = () => {
    setRefreshKey((prev) => prev + 1);
  };

  const fetchCustomModules = async () => {
    try {
      const data = await api.getCustomModules();
      setCustomModules(data || []);
    } catch (err) {
      console.warn('Error al cargar módulos personalizados:', err);
    }
  };

  useEffect(() => {
    if (currentUser?.id) {
      fetchCustomModules();
    } else {
      setCustomModules([]);
    }
  }, [currentUser?.id, refreshKey]);

  // Full-page independent views for Auth & Pricing
  if (currentTab === 'login') {
    return (
      <LoginPage
        onSuccess={handleAuthSuccess}
        onNavigateToRegister={() => handleSelectTab('register')}
      />
    );
  }

  if (currentTab === 'register') {
    return (
      <RegisterPage
        onSuccess={handleAuthSuccess}
        onNavigateToLogin={() => handleSelectTab('login')}
      />
    );
  }

  if (currentTab === 'subscription') {
    return (
      <SubscriptionPage
        onBackToApp={() => handleSelectTab('dashboard')}
      />
    );
  }

  if (currentTab === 'admin-subscriptions') {
    const isUserAdmin = currentUser?.email === 'pablodominguez0226@gmail.com' || currentUser?.role === 'ADMIN';
    if (!isUserAdmin) {
      handleSelectTab('dashboard');
      return null;
    }
    return (
      <AdminSubscriptionsPage
        onBackToApp={() => handleSelectTab('dashboard')}
      />
    );
  }

  if (currentTab === 'mobile') {
    return (
      <div className="min-h-screen bg-[#0f172a]">
        <div className="fixed top-2 right-3 z-50">
          <button
            onClick={() => handleSelectTab('dashboard')}
            className="px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-[10px] font-bold text-slate-300 hover:text-white transition-all shadow-lg backdrop-blur-md cursor-pointer"
          >
            Escritorio &rarr;
          </button>
        </div>
        <MobilePage key={refreshKey} />

        <WorkspaceSetupWizard
          isOpen={isWorkspaceWizardOpen}
          onClose={() => setIsWorkspaceWizardOpen(false)}
          onPlanApplied={(updated) => {
            setIsWorkspaceWizardOpen(false);
            if (updated) {
              setCurrentUser(updated);
              localStorage.setItem('lifeflow_user', JSON.stringify(updated));
              cleanOrphanStorage(updated.id);
            } else {
              const up = { ...currentUser, hasCompletedOnboarding: true };
              setCurrentUser(up);
              localStorage.setItem('lifeflow_user', JSON.stringify(up));
              if (currentUser?.id) cleanOrphanStorage(currentUser.id);
            }
            handleDataChange();
          }}
        />
      </div>
    );
  }

  const renderContent = () => {
    if (currentTab.startsWith('custom-module-')) {
      const moduleId = currentTab.replace('custom-module-', '');
      return (
        <CustomModuleView
          key={currentTab}
          moduleId={moduleId}
          onEditModule={(mod) => {
            setEditingCustomModule(mod);
            setIsModuleBuilderOpen(true);
          }}
          onModuleDeleted={(deletedId) => {
            setCustomModules((prev) => prev.filter((m) => m.id !== deletedId));
            handleSelectTab('dashboard');
            handleDataChange();
          }}
          onOpenModuleRequest={() => setIsModuleRequestOpen(true)}
        />
      );
    }

    switch (currentTab) {
      case 'dashboard':
        return (
          <DashboardView
            key={refreshKey}
            onNavigateToCalendar={() => setCurrentTab('calendar')}
            onNavigateToAcademic={() => setCurrentTab('academic')}
            onNavigateToSports={() => setCurrentTab('sports')}
            onOpenReplan={(taskId) => setReplanTaskId(taskId)}
            onOpenDailyPlanner={() => setIsDailyPlanOpen(true)}
            onOpenNewActivity={() => setIsNewActivityOpen(true)}
            onOpenAiAssistant={() => setIsAiWizardOpen(true)}
          />
        );
      case 'calendar':
        return (
          <CalendarView
            key={refreshKey}
            onOpenReplan={(taskId) => setReplanTaskId(taskId)}
            onOpenNewActivity={() => setIsNewActivityOpen(true)}
            onOpenWeeklyGenerator={() => {
              setWeeklyRitualMode(false);
              setWeeklyInitialStartDate(undefined);
              setIsWeeklyGenOpen(true);
            }}
            onOpenSundayRitual={(nextMondayStr) => {
              setWeeklyRitualMode(true);
              setWeeklyInitialStartDate(nextMondayStr);
              setIsWeeklyGenOpen(true);
            }}
            onOpenWorkspaceWizard={() => setIsWorkspaceWizardOpen(true)}
            onOpenSync={() => setIsSyncModalOpen(true)}
          />
        );
      case 'academic':
        if (!hasAcademic) {
          return (
            <div className="max-w-xl mx-auto my-14 p-8 rounded-3xl bg-[#121215] border border-[#27272A] text-center space-y-4 shadow-xl">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center mx-auto text-purple-400">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">Módulo Académico Oculto</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Este módulo está desactivado para mantener tu interfaz 100% limpia y enfocada en tu trabajo y pasatiempos. Puedes activarlo cuando desees desde Configuración.
              </p>
              <button
                onClick={() => handleSelectTab('settings')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E50914] text-white hover:bg-[#c90812] transition-all cursor-pointer shadow-sm"
              >
                Configurar Mis Módulos
              </button>
            </div>
          );
        }
        return (
          <AcademicoPage
            key="academic-page"
            onSync={handleDataChange}
            onOpenDailyPlanner={() => setIsDailyPlanOpen(true)}
            onOpenWeeklyGenerator={() => setIsWeeklyGenOpen(true)}
            onOpenRecurringRules={() => setIsRecurringRulesOpen(true)}
            hideTopHeader={true}
            externalNewSubjectModalOpen={isNewSubjectOpen}
            onCloseExternalNewSubjectModal={() => setIsNewSubjectOpen(false)}
          />
        );
      case 'sports':
        return <SportsView key={refreshKey} />;
      case 'habits':
        return <HabitsView key={refreshKey} />;
      case 'readings':
        return <ReadingView key={refreshKey} />;
      case 'cartera':
        return <CarteraPage key={refreshKey} />;
      case 'stats':
        return <StatsView key={refreshKey} />;
      case 'settings':
        return (
          <div className="max-w-[1600px] mx-auto p-6 space-y-6 bg-[#09090B] text-white">
            <h2 className="text-xl font-extrabold text-white tracking-tight">Configuración del Sistema</h2>

            {/* Panel de Mis Módulos Activos */}
            <ActiveModulesPanel
              currentUser={currentUser}
              onUserUpdated={(u) => {
                setCurrentUser(u);
                handleDataChange();
              }}
              onOpenWorkspaceWizard={() => setIsWorkspaceWizardOpen(true)}
            />

            {/* Constructor de Módulos & Solicitudes */}
            <div className="bg-[#121215] border border-[#27272A] p-6 rounded-2xl max-w-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-400" />
                    <span>Módulos Personalizados ({customModules.length})</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Crea tus propios módulos con campos dinámicos (texto, números, fechas y casillas).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomModule(null);
                    setIsModuleBuilderOpen(true);
                  }}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Diseñar Módulo</span>
                </button>
              </div>

              {customModules.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  {customModules.map((mod) => (
                    <div
                      key={mod.id}
                      onClick={() => handleSelectTab(`custom-module-${mod.id}`)}
                      className="p-3 bg-[#18181B] rounded-xl border border-[#27272A] hover:border-zinc-500 transition-all cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: mod.color || '#3b82f6' }}
                        />
                        <span className="text-xs font-bold text-white truncate">{mod.name}</span>
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {mod._count?.items ?? 0} {mod._count?.items === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">¿Requieres funciones o vistas a medida?</span>
                <button
                  type="button"
                  onClick={() => setIsModuleRequestOpen(true)}
                  className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Pedir módulo al Administrador</span>
                </button>
              </div>
            </div>
            <div className="bg-[#121215] border border-[#27272A] p-6 rounded-2xl max-w-2xl space-y-4">
              <h3 className="text-sm font-bold text-white">Restricciones Personales Inviolables</h3>
              <div className="space-y-3 text-xs font-mono">
                <div className="flex justify-between p-3 bg-[#18181B] rounded-xl border border-zinc-800">
                  <span className="text-zinc-400">Hora máxima de dormir:</span>
                  <span className="font-bold text-zinc-200">00:00 (Protegida)</span>
                </div>
                <div className="flex justify-between p-3 bg-[#18181B] rounded-xl border border-zinc-800">
                  <span className="text-zinc-400">Hora objetivo despertar:</span>
                  <span className="font-bold text-white">06:30 — 07:00</span>
                </div>
                <div className="flex justify-between p-3 bg-[#18181B] rounded-xl border border-zinc-800">
                  <span className="text-zinc-400">Horas objetivo de sueño:</span>
                  <span className="font-bold text-white">7.5 horas</span>
                </div>
                <div className="flex justify-between p-3 bg-[#18181B] rounded-xl border border-zinc-800">
                  <span className="text-zinc-400">Buffer personal mínimo:</span>
                  <span className="font-bold text-zinc-300">15% del tiempo libre semanal</span>
                </div>
              </div>
            </div>

            {/* Suscripción PRO Link */}
            <div className="bg-[#121215] border border-[#27272A] p-6 rounded-2xl max-w-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Plan & Facturación</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Estado actual: <span className="font-bold text-white uppercase">{currentUser?.plan || 'PRO'}</span>
                  </p>
                </div>
                <button
                  onClick={() => handleSelectTab('subscription')}
                  className="px-4 py-2 bg-[#E50914] hover:bg-[#c90812] text-white rounded-xl text-xs font-semibold transition-all shadow-sm cursor-pointer"
                >
                  Administrar Plan
                </button>
              </div>
            </div>

            {/* Zona de Reinicio / Onboarding */}
            <div className="bg-[#121215] border border-[#27272A] p-6 rounded-2xl max-w-2xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-amber-400" />
                    Cuestionario de Inicio & Onboarding
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Vuelve a lanzar el cuestionario inicial de 5 áreas (Estudio, Trabajo, Proyectos, Hábitos y Lectura) para rediseñar tu espacio desde cero cuando quieras.
                  </p>
                </div>
                <button
                  onClick={async () => {
                    try {
                      cleanResidualStorageExceptAuth();
                      const res = await api.resetOnboarding();
                      if (res && res.user) {
                        setCurrentUser(res.user);
                        localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
                      }
                      setIsWorkspaceWizardOpen(true);
                    } catch (e) {
                      console.error('Error al reiniciar onboarding:', e);
                      cleanResidualStorageExceptAuth();
                      setIsWorkspaceWizardOpen(true);
                    }
                  }}
                  className="px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer shrink-0 flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar Configuración Inicial</span>
                </button>
              </div>
            </div>
          </div>
        );
      default:
        return (
          <DashboardView
            key={refreshKey}
            onNavigateToCalendar={() => setCurrentTab('calendar')}
            onNavigateToAcademic={() => setCurrentTab('academic')}
            onNavigateToSports={() => setCurrentTab('sports')}
            onOpenReplan={(taskId) => setReplanTaskId(taskId)}
            onOpenDailyPlanner={() => setIsDailyPlanOpen(true)}
            onOpenNewActivity={() => setIsNewActivityOpen(true)}
          />
        );
    }
  };

  return (
    <div className="flex min-h-screen bg-[#09090B] text-white selection:bg-white/20 selection:text-white">
      {/* Fixed Sidebar */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenGuide={() => setIsOnboardingTourOpen(true)}
        onOpenAiAssistant={() => setIsWorkspaceWizardOpen(true)}
        customModules={customModules}
        onOpenCreateCustomModule={() => {
          setEditingCustomModule(null);
          setIsModuleBuilderOpen(true);
        }}
        onOpenModuleRequest={() => setIsModuleRequestOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#09090B]">
        <Header
          currentTab={currentTab}
          isAcademic={hasAcademic}
          onOpenDailyPlanner={() => setIsDailyPlanOpen(true)}
          onOpenWeeklyGenerator={() => setIsWeeklyGenOpen(true)}
          onOpenNewActivity={() => setIsNewActivityOpen(true)}
          onOpenRecurringRules={() => setIsRecurringRulesOpen(true)}
          onSync={() => setIsSyncModalOpen(true)}
          onOpenNewSubject={currentTab === 'academic' ? () => setIsNewSubjectOpen(true) : undefined}
        />

        <main className="flex-1 overflow-y-auto pb-28 sm:pb-12 bg-[#09090B]">
          {renderContent()}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (< md) */}
      <nav
        aria-label="Navegación Móvil LifeFlow"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-t border-[#27272A] md:hidden px-3 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around select-none shadow-[0_-4px_24px_rgba(0,0,0,0.6)]"
      >
        <button
          onClick={() => handleSelectTab('dashboard')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all min-w-[54px] min-h-[46px] active:scale-95 cursor-pointer ${
            currentTab === 'dashboard' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <LayoutDashboard className={`w-5 h-5 transition-transform ${currentTab === 'dashboard' ? 'stroke-[2.5] scale-105 text-white' : ''}`} />
          <span className={`text-[10px] mt-1 font-semibold tracking-tight ${currentTab === 'dashboard' ? 'text-white font-bold' : ''}`}>
            Mi Día
          </span>
        </button>

        <button
          onClick={() => handleSelectTab('mobile')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all min-w-[54px] min-h-[46px] active:scale-95 cursor-pointer ${
            currentTab === 'mobile' ? 'text-[#e50914]' : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <Smartphone className={`w-5 h-5 transition-transform ${currentTab === 'mobile' ? 'stroke-[2.5] scale-105 text-[#e50914]' : ''}`} />
          <span className={`text-[10px] mt-1 font-semibold tracking-tight ${currentTab === 'mobile' ? 'text-[#e50914] font-bold' : ''}`}>
            Rápido
          </span>
        </button>

        {hasAcademic && (
          <button
            onClick={() => handleSelectTab('academic')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all min-w-[54px] min-h-[46px] active:scale-95 cursor-pointer ${
              currentTab === 'academic' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <GraduationCap className={`w-5 h-5 transition-transform ${currentTab === 'academic' ? 'stroke-[2.5] scale-105 text-white' : ''}`} />
            <span className={`text-[10px] mt-1 font-semibold tracking-tight ${currentTab === 'academic' ? 'text-white font-bold' : ''}`}>
              Académico
            </span>
          </button>
        )}

        <button
          onClick={() => setCurrentTab('habits')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all min-w-[54px] min-h-[46px] active:scale-95 cursor-pointer ${
            currentTab === 'habits' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <Heart className={`w-5 h-5 transition-transform ${currentTab === 'habits' ? 'stroke-[2.5] scale-105 text-white' : ''}`} />
          <span className={`text-[10px] mt-1 font-semibold tracking-tight ${currentTab === 'habits' ? 'text-white font-bold' : ''}`}>
            Hábitos
          </span>
        </button>

        <button
          onClick={() => handleSelectTab('cartera')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all min-w-[48px] min-h-[46px] active:scale-95 cursor-pointer ${
            currentTab === 'cartera' ? 'text-teal-400' : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <Wallet className={`w-5 h-5 transition-transform ${currentTab === 'cartera' ? 'stroke-[2.5] scale-105 text-teal-400' : ''}`} />
          <span className={`text-[10px] mt-1 font-semibold tracking-tight ${currentTab === 'cartera' ? 'text-teal-400 font-bold' : ''}`}>
            Cartera
          </span>
        </button>

        <button
          onClick={() => handleSelectTab('subscription')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all min-w-[54px] min-h-[46px] active:scale-95 cursor-pointer ${
            currentTab === 'subscription' ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <Sparkles className={`w-5 h-5 transition-transform ${currentTab === 'subscription' ? 'stroke-[2.5] scale-105 text-amber-400' : ''}`} />
          <span className={`text-[10px] mt-1 font-semibold tracking-tight ${currentTab === 'subscription' ? 'text-amber-400 font-bold' : ''}`}>
            Pro
          </span>
        </button>
      </nav>

      {/* Global Modals */}
      <WeeklyGeneratorModal
        isOpen={isWeeklyGenOpen}
        onClose={() => {
          setIsWeeklyGenOpen(false);
          setWeeklyRitualMode(false);
          setWeeklyInitialStartDate(undefined);
        }}
        onSuccess={handleDataChange}
        ritualMode={weeklyRitualMode}
        initialStartDate={weeklyInitialStartDate}
      />

      <DailyPlanModal
        isOpen={isDailyPlanOpen}
        onClose={() => setIsDailyPlanOpen(false)}
      />

      <ReplanModal
        taskId={replanTaskId}
        onClose={() => setReplanTaskId(null)}
        onSuccess={handleDataChange}
      />

      <NewActivityModal
        isOpen={isNewActivityOpen}
        onClose={() => setIsNewActivityOpen(false)}
        onSuccess={handleDataChange}
      />

      <RecurringRulesModal
        isOpen={isRecurringRulesOpen}
        onClose={() => setIsRecurringRulesOpen(false)}
        onRulesChanged={handleDataChange}
      />

      <SyncCalendarModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onNavigateToSubscription={() => handleSelectTab('subscription')}
      />

      <OnboardingTour
        isOpen={isOnboardingTourOpen}
        onClose={() => setIsOnboardingTourOpen(false)}
        onComplete={(starterPackLoaded) => {
          setIsOnboardingTourOpen(false);
          const updated = { ...currentUser, hasCompletedOnboarding: true };
          setCurrentUser(updated);
          localStorage.setItem('lifeflow_user', JSON.stringify(updated));
          if (starterPackLoaded) {
            handleDataChange();
          }
        }}
      />

      <AiOnboardingWizard
        isOpen={isAiWizardOpen}
        onClose={() => setIsAiWizardOpen(false)}
        onPlanApplied={() => {
          setIsAiWizardOpen(false);
          const updated = { ...currentUser, hasCompletedOnboarding: true };
          setCurrentUser(updated);
          localStorage.setItem('lifeflow_user', JSON.stringify(updated));
          handleDataChange();
        }}
      />

      <WorkspaceSetupWizard
        isOpen={isWorkspaceWizardOpen}
        onClose={() => setIsWorkspaceWizardOpen(false)}
        onPlanApplied={(updated) => {
          setIsWorkspaceWizardOpen(false);
          if (updated) {
            setCurrentUser(updated);
            localStorage.setItem('lifeflow_user', JSON.stringify(updated));
            cleanOrphanStorage(updated.id);
          } else {
            const up = { ...currentUser, hasCompletedOnboarding: true };
            setCurrentUser(up);
            localStorage.setItem('lifeflow_user', JSON.stringify(up));
            if (currentUser?.id) cleanOrphanStorage(currentUser.id);
          }
          handleDataChange();
        }}
      />

      <CustomModuleBuilderModal
        isOpen={isModuleBuilderOpen}
        onClose={() => {
          setIsModuleBuilderOpen(false);
          setEditingCustomModule(null);
        }}
        initialModule={editingCustomModule}
        onModuleSaved={(savedMod) => {
          fetchCustomModules();
          handleSelectTab(`custom-module-${savedMod.id}`);
        }}
        onOpenModuleRequest={() => {
          setIsModuleBuilderOpen(false);
          setIsModuleRequestOpen(true);
        }}
      />

      <ModuleRequestModal
        isOpen={isModuleRequestOpen}
        onClose={() => setIsModuleRequestOpen(false)}
      />
    </div>
  );
}

export default App;
