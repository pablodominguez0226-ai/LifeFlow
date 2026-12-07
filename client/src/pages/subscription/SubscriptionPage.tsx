import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import {
  Check,
  X,
  Sparkles,
  Zap,
  Calendar,
  Send,
  ShieldCheck,
  ArrowRight,
  Copy,
  CheckCheck,
  AlertTriangle,
  QrCode,
  Building,
  Flame,
  Brain,
  Clock,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface SubscriptionPageProps {
  onBackToApp?: () => void;
}

interface PaymentRecord {
  id: string;
  method: 'BANK_TRANSFER' | 'CRYPTO_USDT_TRC20';
  amountUsd: number;
  reference: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt?: string | null;
}

export const SubscriptionPage: React.FC<SubscriptionPageProps> = ({ onBackToApp }) => {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  // Form Bank
  const [bankReference, setBankReference] = useState('');
  const [submittingBank, setSubmittingBank] = useState(false);

  // Form Crypto
  const [cryptoReference, setCryptoReference] = useState('');
  const [submittingCrypto, setSubmittingCrypto] = useState(false);

  // Global feedbacks
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const CBU_NUMBER = '0000076500000005035812';
  const WALLET_ADDRESS = 'TVQhQRQRwce1SyPkeagsCvEKTJtLN3TKXs';

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoadingUser(true);
      const [userRes, paymentsRes] = await Promise.all([
        api.getMe().catch(() => null),
        api.getMyPayments().catch(() => []),
      ]);
      if (userRes?.user) {
        setCurrentUser(userRes.user);
      }
      if (Array.isArray(paymentsRes)) {
        setPayments(paymentsRes);
      }
    } catch {
      // Ignored
    } finally {
      setLoadingUser(false);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  const handleSubmitBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankReference.trim()) {
      setFeedbackError('Por favor ingresá el número de comprobante u operación bancaria.');
      return;
    }

    setSubmittingBank(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      await api.submitPaymentReceipt({
        method: 'BANK_TRANSFER',
        reference: bankReference.trim(),
      });
      setFeedbackSuccess('¡Comprobante bancario enviado con éxito! Se revisará y tu Plan PRO se activará a la brevedad.');
      setBankReference('');
      // Recargar pagos
      const updatedPayments = await api.getMyPayments().catch(() => []);
      if (Array.isArray(updatedPayments)) setPayments(updatedPayments);
    } catch (err: any) {
      setFeedbackError(err.message || 'Error al enviar comprobante bancario');
    } finally {
      setSubmittingBank(false);
    }
  };

  const handleSubmitCrypto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cryptoReference.trim()) {
      setFeedbackError('Por favor ingresá el Hash de Transacción (TXID) de Tron.');
      return;
    }

    setSubmittingCrypto(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      await api.submitPaymentReceipt({
        method: 'CRYPTO_USDT_TRC20',
        reference: cryptoReference.trim(),
      });
      setFeedbackSuccess('¡Pago Crypto USDT enviado con éxito! Se verificará el TXID en la red Tron y tu Plan PRO se activará.');
      setCryptoReference('');
      // Recargar pagos
      const updatedPayments = await api.getMyPayments().catch(() => []);
      if (Array.isArray(updatedPayments)) setPayments(updatedPayments);
    } catch (err: any) {
      setFeedbackError(err.message || 'Error al enviar comprobante de pago cripto');
    } finally {
      setSubmittingCrypto(false);
    }
  };

  const isPro = currentUser?.plan === 'PRO' || currentUser?.role === 'ADMIN';

  const formatExpiryDate = (dateStr?: string | null) => {
    if (!dateStr) return null;
    try {
      return format(new Date(dateStr), "d 'de' MMMM, yyyy", { locale: es });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] text-white selection:bg-[#e50914]/30 px-4 py-10 md:py-16 flex flex-col items-center">
      <div className="w-full max-w-6xl space-y-12">
        {/* Navigation & Hero Section */}
        <div className="flex flex-col items-center text-center space-y-4">
          {onBackToApp && (
            <button
              onClick={onBackToApp}
              className="px-4 py-1.5 rounded-full bg-[#161b22] border border-[#30363d] text-xs font-semibold text-zinc-300 hover:text-white hover:border-zinc-500 transition-all cursor-pointer mb-2 flex items-center gap-1.5"
            >
              <span>← Volver a mi espacio de trabajo</span>
            </button>
          )}

          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#161b22] border border-[#e50914]/40 text-[#ff7b72] text-xs font-bold tracking-wide shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Propuesta LifeFlow PRO</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white max-w-3xl leading-[1.15]">
            Automatizá tu rutina y multiplicá tu enfoque con{' '}
            <span className="bg-gradient-to-r from-[#e50914] via-[#ff7b72] to-amber-400 bg-clip-text text-transparent">
              LifeFlow PRO
            </span>
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 max-w-2xl font-normal leading-relaxed">
            Ahorrá más de 10 horas semanales delegando la planificación a la IA y sincronizando tus hábitos, exámenes y tareas con Telegram y Google Calendar.
          </p>

          {/* Banner de Vigencia PRO si el usuario ya es PRO */}
          {isPro && (
            <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/70 to-[#161b22] border border-emerald-500/50 flex items-center gap-3.5 max-w-xl text-left shadow-lg">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/40">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase text-emerald-300 tracking-wider">
                    Plan PRO Activo
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-500/40">
                    Vigente
                  </span>
                </div>
                <p className="text-xs text-zinc-300 mt-0.5">
                  {currentUser?.proExpiresAt
                    ? `Vencimiento programado: ${formatExpiryDate(currentUser.proExpiresAt)}`
                    : 'Acceso PRO Ilimitado activado'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* COMPARATIVA VISUAL FREE VS PRO */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-5xl mx-auto items-stretch">
          {/* Card FREE */}
          <div className="flex flex-col justify-between bg-[#161b22] border border-[#30363d] rounded-3xl p-6 sm:p-8 relative">
            <div className="space-y-6">
              <div className="space-y-2">
                <span className="text-xs font-bold text-zinc-400 tracking-wider uppercase font-mono">
                  Comunidad Libre
                </span>
                <h3 className="text-2xl font-black text-white">Plan FREE</h3>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-4xl font-extrabold text-white">$0</span>
                  <span className="text-xs text-zinc-400">/ siempre gratis</span>
                </div>
                <p className="text-xs text-zinc-400 pt-1 leading-relaxed">
                  Para quienes comienzan a organizar su día a día de forma manual.
                </p>
              </div>

              <div className="border-t border-[#30363d] pt-6 space-y-3.5 text-xs">
                <div className="flex items-start gap-3 text-zinc-300">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Dashboard personal y agenda diaria</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-300">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Hasta 3 hábitos activos con seguimiento diario</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-300">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Tablero Kanban básico de proyectos</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-300">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>3 consultas al Asistente IA (o ilimitado con tu propia API Key BYOK)</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-500">
                  <X className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                  <span>Sin automatizaciones con bot de Telegram (@LifeFlowwBot)</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-500">
                  <X className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                  <span>Sin sincronización en vivo con Google Calendar (.ics)</span>
                </div>
                <div className="flex items-start gap-3 text-zinc-500">
                  <X className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                  <span>Sin Streak Freeze ni Heatmap anual completo</span>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-[#30363d]">
              {!isPro ? (
                <div className="w-full py-2.5 rounded-xl bg-[#0d1117] border border-[#30363d] text-center text-xs font-bold text-zinc-400">
                  ✓ Tu Plan Actual
                </div>
              ) : (
                <div className="w-full py-2.5 rounded-xl bg-[#0d1117]/50 border border-[#30363d]/50 text-center text-xs font-semibold text-zinc-600">
                  Plan Base
                </div>
              )}
            </div>
          </div>

          {/* Card PRO */}
          <div className="flex flex-col justify-between bg-gradient-to-b from-[#1c222c] to-[#161b22] border-2 border-[#e50914] rounded-3xl p-6 sm:p-8 relative shadow-2xl shadow-[#e50914]/15">
            {/* Tag Destacado */}
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
              <span className="px-4 py-1 rounded-full text-[10px] font-mono font-black tracking-wider uppercase bg-[#e50914] text-white shadow-lg shadow-[#e50914]/40">
                ⭐ ACCESO TOTAL & AUTOMATIZACIÓN
              </span>
            </div>

            <div className="space-y-6">
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#ff7b72] tracking-wider uppercase font-mono">
                  Experiencia Completa
                </span>
                <h3 className="text-2xl font-black text-white flex items-center gap-2">
                  <span>Plan PRO</span>
                  <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
                </h3>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-extrabold text-white">$3</span>
                  <span className="text-xs text-zinc-300 font-semibold">
                    USD en Crypto (USDT) · $5 USD Transferencia
                  </span>
                </div>
                <p className="text-xs text-zinc-400 pt-1 leading-relaxed">
                  Tu segundo cerebro hiper-conectado a tu móvil y calendario sin límites.
                </p>
              </div>

              <div className="border-t border-[#30363d] pt-6 space-y-4 text-xs">
                {/* Telegram */}
                <div className="flex items-start gap-3 text-white">
                  <div className="p-1 rounded-lg bg-sky-500/10 text-sky-400 shrink-0 mt-0.5">
                    <Send className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-sky-300">Asistente 24/7 en Telegram (@LifeFlowwBot):</span>
                    <p className="text-zinc-300 mt-0.5 leading-relaxed">
                      Briefing matutino automático a las 07:05 AM, registro de hábitos por texto rápido ("gym hecho") y captura de ideas al Kanban desde el celular.
                    </p>
                  </div>
                </div>

                {/* Google Calendar */}
                <div className="flex items-start gap-3 text-white">
                  <div className="p-1 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">
                    <Calendar className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-blue-300">Sincronización en vivo con Google Calendar:</span>
                    <p className="text-zinc-300 mt-0.5 leading-relaxed">
                      Feed .ics en tiempo real para reflejar exámenes, cursadas y bloques de estudio directamente en tu móvil o Mac.
                    </p>
                  </div>
                </div>

                {/* Heatmap & Streak Freeze */}
                <div className="flex items-start gap-3 text-white">
                  <div className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5">
                    <Flame className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-emerald-300">Hábitos & Analítica Avanzada:</span>
                    <p className="text-zinc-300 mt-0.5 leading-relaxed">
                      Hábitos ilimitados, Heatmap anual estilo GitHub y Streak Freeze para congelar días y proteger tus rachas.
                    </p>
                  </div>
                </div>

                {/* Kanban Ilimitado */}
                <div className="flex items-start gap-3 text-white">
                  <div className="p-1 rounded-lg bg-purple-500/10 text-purple-400 shrink-0 mt-0.5">
                    <Brain className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-purple-300">Matriz de Eisenhower & Kanban Ilimitado:</span>
                    <p className="text-zinc-300 mt-0.5 leading-relaxed">
                      Gestión integral de proyectos, materias universitarias y finanzas sin topes ni bloqueos.
                    </p>
                  </div>
                </div>

                {/* Planificador de Exámenes */}
                <div className="flex items-start gap-3 text-white">
                  <div className="p-1 rounded-lg bg-amber-500/10 text-amber-400 shrink-0 mt-0.5">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-amber-300">Planificador Inteligente de Exámenes:</span>
                    <p className="text-zinc-300 mt-0.5 leading-relaxed">
                      Cálculo y distribución automática de horas de estudio según fecha límite y ponderación de dificultad.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-[#30363d]">
              <a
                href="#checkout-manual"
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#e50914] to-[#ff7b72] hover:opacity-95 active:scale-98 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-[#e50914]/30 transition-all cursor-pointer"
              >
                <span>Elegir Método de Activación</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        {/* FEEDBACK NOTIFICATIONS */}
        {feedbackSuccess && (
          <div className="max-w-4xl mx-auto p-4 rounded-2xl bg-emerald-950/70 border border-emerald-500/60 text-emerald-200 text-xs flex items-center justify-between shadow-xl">
            <div className="flex items-center gap-2.5">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{feedbackSuccess}</span>
            </div>
            <button
              onClick={() => setFeedbackSuccess(null)}
              className="text-emerald-400 hover:text-white cursor-pointer ml-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {feedbackError && (
          <div className="max-w-4xl mx-auto p-4 rounded-2xl bg-red-950/70 border border-red-500/60 text-red-200 text-xs flex items-center justify-between shadow-xl">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{feedbackError}</span>
            </div>
            <button
              onClick={() => setFeedbackError(null)}
              className="text-red-400 hover:text-white cursor-pointer ml-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* SECCIÓN CHECKOUT MANUAL (2 COLUMNAS) */}
        <div id="checkout-manual" className="space-y-6 pt-4">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Activación Inmediata de tu Plan PRO
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl mx-auto">
              Elegí entre transferencia en pesos o criptomonedas con descuento especial. Ambos métodos cuentan con aprobación rápida.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto items-stretch">
            {/* OPCIÓN A: TRANSFERENCIA BANCARIA */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/30">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Opción A: Transferencia Bancaria</h3>
                      <p className="text-[11px] text-zinc-400">ARS / USD al cambio oficial o equivalente</p>
                    </div>
                  </div>
                  <span className="text-base font-extrabold text-white font-mono">$5.00 USD</span>
                </div>

                <div className="space-y-2 pt-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
                    CBU para transferencia:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={CBU_NUMBER}
                      className="flex-1 bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs font-mono text-zinc-200 outline-none select-all"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(CBU_NUMBER, 'cbu')}
                      className="px-3.5 py-2.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                    >
                      {copiedKey === 'cbu' ? (
                        <>
                          <CheckCheck className="w-4 h-4 text-emerald-400" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-zinc-400" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Realizá la transferencia desde Mercado Pago, Ualá o tu banco e ingresá el número de comprobante o ID de transferencia para validarlo.
                </p>
              </div>

              {/* Formulario Transferencia */}
              <form onSubmit={handleSubmitBank} className="border-t border-[#30363d] pt-4 space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-300 block">
                    Número de Comprobante / Operación:
                  </label>
                  <input
                    type="text"
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value)}
                    placeholder="Ej: 1049583021 o nro de transacción"
                    required
                    disabled={submittingBank}
                    className="w-full bg-[#0d1117] border border-[#30363d] focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none transition-all disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingBank}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50"
                >
                  {submittingBank ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verificando envío...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Enviar Comprobante</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* OPCIÓN B: CRIPTO USDT TRC-20 */}
            <div className="bg-[#161b22] border-2 border-emerald-500/60 rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-5 relative shadow-xl shadow-emerald-950/20">
              {/* Badge Promo Crypto */}
              <div className="absolute -top-3.5 right-6">
                <span className="px-3.5 py-1 rounded-full text-[10px] font-mono font-black tracking-wider uppercase bg-emerald-500 text-black shadow-lg">
                  🔥 AHORRÁS 40% - PROMO CRYPTO
                </span>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Opción B: Cripto USDT TRC-20</h3>
                      <p className="text-[11px] text-zinc-400">Red Tron (TRC-20)</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-zinc-500 line-through mr-1 font-mono">~$5.00~</span>
                    <span className="text-base font-extrabold text-emerald-400 font-mono">$3.00 USD</span>
                  </div>
                </div>

                {/* Alerta Roja/Naranja TRC-20 */}
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/50 flex items-start gap-2.5 text-[11px] text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Atención:</strong> Enviar exclusivamente por la red <strong>Tron (TRC-20)</strong>. Envíos por otras redes (ERC-20, BSC, Polygon) resultarán en pérdida irrecuperable.
                  </span>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
                    Dirección de Wallet USDT (TRC-20):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={WALLET_ADDRESS}
                      className="flex-1 bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs font-mono text-zinc-200 outline-none select-all"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(WALLET_ADDRESS, 'wallet')}
                      className="px-3.5 py-2.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                    >
                      {copiedKey === 'wallet' ? (
                        <>
                          <CheckCheck className="w-4 h-4 text-emerald-400" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-zinc-400" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Formulario Crypto */}
              <form onSubmit={handleSubmitCrypto} className="border-t border-[#30363d] pt-4 space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-300 block">
                    Hash de Transacción (TXID):
                  </label>
                  <input
                    type="text"
                    value={cryptoReference}
                    onChange={(e) => setCryptoReference(e.target.value)}
                    placeholder="Ej: e4b2c1f8a9e7d6..."
                    required
                    disabled={submittingCrypto}
                    className="w-full bg-[#0d1117] border border-[#30363d] focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none transition-all disabled:opacity-50 font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingCrypto}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50"
                >
                  {submittingCrypto ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Registrando TXID...</span>
                    </>
                  ) : (
                    <>
                      <QrCode className="w-4 h-4" />
                      <span>Confirmar Pago Cripto ($3 USD)</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* HISTORIAL DE COMPROBANTES ("MIS COMPROBANTES") */}
        <div className="max-w-5xl mx-auto space-y-4 pt-4 border-t border-[#30363d]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">Mis Comprobantes Enviados</h3>
              <p className="text-xs text-zinc-400">
                Seguimiento en tiempo real del estado de tus solicitudes de activación.
              </p>
            </div>
            <button
              onClick={loadData}
              className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
            >
              Actualizar lista
            </button>
          </div>

          {payments.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#161b22] border border-[#30363d] text-center space-y-2">
              <p className="text-xs text-zinc-400">
                No registrás comprobantes enviados aún. Cuando transfieras o pagues con USDT, aparecerán acá.
              </p>
            </div>
          ) : (
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0d1117] text-zinc-400 border-b border-[#30363d] font-mono uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Fecha</th>
                      <th className="py-3 px-4">Método</th>
                      <th className="py-3 px-4">Monto</th>
                      <th className="py-3 px-4">Referencia / TXID</th>
                      <th className="py-3 px-4 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#30363d]">
                    {payments.map((p) => {
                      const formattedDate = format(new Date(p.createdAt), "d MMM yyyy, HH:mm", { locale: es });
                      return (
                        <tr key={p.id} className="hover:bg-[#21262d]/50 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-zinc-300">{formattedDate}</td>
                          <td className="py-3.5 px-4">
                            {p.method === 'CRYPTO_USDT_TRC20' ? (
                              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                                <QrCode className="w-3.5 h-3.5" /> USDT TRC-20
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-blue-400 font-semibold">
                                <Building className="w-3.5 h-3.5" /> Transferencia
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-white">
                            ${Number(p.amountUsd).toFixed(2)} USD
                          </td>
                          <td className="py-3.5 px-4 font-mono text-zinc-400 max-w-[200px] truncate select-all">
                            {p.reference}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {p.status === 'PENDING' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                                En revisión
                              </span>
                            )}
                            {p.status === 'APPROVED' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                <Check className="w-3 h-3 text-emerald-400" />
                                Activo
                              </span>
                            )}
                            {p.status === 'REJECTED' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-red-500/20 text-red-300 border border-red-500/40">
                                <X className="w-3 h-3 text-red-400" />
                                Rechazado
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SubscriptionPage;
