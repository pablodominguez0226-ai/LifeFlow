import React, { useEffect, useState } from 'react';
import { api, type ModuleRequest } from '../../api/client';
import {
  ShieldCheck,
  Check,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  Clock,
  CheckCircle2,
  User,
  CreditCard,
  DollarSign,
  MessageSquare,
  Sparkles,
  Send,
  Filter
} from 'lucide-react';

interface ManualPayment {
  id: string;
  userId: string;
  method: string;
  amountUsd?: number;
  amount?: number;
  reference?: string;
  currency?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  receiptUrl?: string | null;
  cryptoTxHash?: string | null;
  senderInfo?: string | null;
  createdAt: string;
  user?: {
    id: string;
    name?: string;
    email: string;
    plan: string;
    proExpiresAt?: string | null;
  };
}

interface AdminSubscriptionsPageProps {
  onBackToApp: () => void;
}

export const AdminSubscriptionsPage: React.FC<AdminSubscriptionsPageProps> = ({ onBackToApp }) => {
  const [activeTab, setActiveTab] = useState<'payments' | 'requests'>('payments');
  const [payments, setPayments] = useState<ManualPayment[]>([]);
  const [requests, setRequests] = useState<ModuleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // States for request edits in admin view
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Record<string, 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED'>>({});
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const fetchPayments = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminPayments();
      setPayments(data || []);
    } catch (err: any) {
      setError(err.message || 'Error al cargar pagos pendientes');
    } finally {
      setLoading(false);
    }
  };

  const fetchRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminModuleRequests();
      setRequests(data || []);
      // Initialize replies and statuses
      const initialReplies: Record<string, string> = {};
      const initialStatuses: Record<string, any> = {};
      (data || []).forEach((r) => {
        initialReplies[r.id] = r.adminReply || '';
        initialStatuses[r.id] = r.status;
      });
      setReplies(initialReplies);
      setStatuses(initialStatuses);
    } catch (err: any) {
      setError(err.message || 'Error al cargar solicitudes de módulos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'payments') {
      fetchPayments();
    } else {
      fetchRequests();
    }
  }, [activeTab]);

  const handleApprove = async (paymentId: string) => {
    setProcessingId(paymentId);
    setActionSuccess(null);
    try {
      await api.approvePayment(paymentId);
      setActionSuccess('¡Pago aprobado con éxito! Plan PRO activado por 30 días.');
      await fetchPayments();
    } catch (err: any) {
      setError(err.message || 'Error al aprobar el pago');
    } finally {
      setProcessingId(null);
    }
  };

  const handleUpdateRequest = async (requestId: string) => {
    setProcessingId(requestId);
    setActionSuccess(null);
    setError(null);
    try {
      const status = statuses[requestId] || 'PENDING';
      const adminReply = replies[requestId] || '';
      await api.updateAdminModuleRequest(requestId, {
        status,
        adminReply,
      });
      setActionSuccess('¡Solicitud actualizada y respuesta guardada con éxito!');
      await fetchRequests();
    } catch (err: any) {
      setError(err.message || 'Error al actualizar la solicitud');
    } finally {
      setProcessingId(null);
    }
  };

  const pendingPaymentsCount = payments.filter((p) => p.status === 'PENDING').length;
  const pendingRequestsCount = requests.filter((r) => r.status === 'PENDING').length;

  const filteredRequests = requests.filter((r) => {
    if (statusFilter === 'ALL') return true;
    return r.status === statusFilter;
  });

  return (
    <div className="min-h-screen bg-[#0d1117] text-white p-4 sm:p-8 selection:bg-amber-400/20">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#30363d]">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToApp}
              className="p-2 rounded-xl bg-[#161b22] border border-[#30363d] hover:border-zinc-500 text-zinc-300 hover:text-white transition-all cursor-pointer shadow-sm"
              title="Volver a la aplicación"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40">
                  ADMINISTRACIÓN
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Panel de Control LifeFlow
                </h1>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Gestión centralizada de pagos manuales y solicitudes de módulos de usuarios
              </p>
            </div>
          </div>

          <button
            onClick={activeTab === 'payments' ? fetchPayments : fetchRequests}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#161b22] border border-[#30363d] hover:border-zinc-500 text-xs font-semibold text-zinc-300 hover:text-white transition-all cursor-pointer self-start sm:self-auto disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-[#30363d] pb-2">
          <button
            onClick={() => setActiveTab('payments')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'text-zinc-400 hover:text-white hover:bg-[#161b22]'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Pagos y Suscripciones</span>
            {pendingPaymentsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black bg-amber-400 text-black">
                {pendingPaymentsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('requests')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-sm'
                : 'text-zinc-400 hover:text-white hover:bg-[#161b22]'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Solicitudes de Módulos</span>
            {pendingRequestsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black bg-purple-400 text-black">
                {pendingRequestsCount}
              </span>
            )}
          </button>
        </div>

        {/* Notificaciones */}
        {error && (
          <div className="flex items-center gap-2.5 p-3.5 bg-red-950/60 border border-red-700/80 rounded-xl text-red-200 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="flex items-center gap-2.5 p-3.5 bg-emerald-950/60 border border-emerald-700/80 rounded-xl text-emerald-200 text-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* TAB 1: PAGOS Y SUSCRIPCIONES */}
        {activeTab === 'payments' && (
          <div className="space-y-6">
            {/* Resumen Métricas Admin */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-1">
                <div className="flex items-center justify-between text-zinc-400 text-xs">
                  <span>Pagos Pendientes</span>
                  <Clock className="w-4 h-4 text-amber-400" />
                </div>
                <p className="text-2xl font-black text-amber-400 font-mono">{pendingPaymentsCount}</p>
              </div>

              <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-1">
                <div className="flex items-center justify-between text-zinc-400 text-xs">
                  <span>Total Registros</span>
                  <CreditCard className="w-4 h-4 text-sky-400" />
                </div>
                <p className="text-2xl font-black text-white font-mono">{payments.length}</p>
              </div>

              <div className="p-4 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-1">
                <div className="flex items-center justify-between text-zinc-400 text-xs">
                  <span>Tarifa PRO Mensual</span>
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-black text-emerald-400 font-mono">$3 USD / $3.500 ARS</p>
              </div>
            </div>

            {/* Tabla de Pagos */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-2xl overflow-hidden shadow-xl">
              <div className="px-6 py-4 border-b border-[#30363d] flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>Solicitudes de Pago y Activación</span>
                </h2>
                <span className="text-[11px] font-mono text-zinc-400">
                  {payments.length} transacciones
                </span>
              </div>

              {loading ? (
                <div className="p-12 text-center text-zinc-400 text-xs space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-400" />
                  <p>Consultando base de pagos...</p>
                </div>
              ) : payments.length === 0 ? (
                <div className="p-12 text-center text-zinc-400 text-xs space-y-2">
                  <CreditCard className="w-8 h-8 mx-auto text-zinc-600" />
                  <p>No hay solicitudes de pago registradas por el momento.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#30363d] bg-[#0d1117]/50 text-zinc-400 text-[11px] font-mono uppercase">
                        <th className="py-3 px-4">Usuario</th>
                        <th className="py-3 px-4">Método</th>
                        <th className="py-3 px-4">Monto</th>
                        <th className="py-3 px-4">Detalles / Tx</th>
                        <th className="py-3 px-4">Estado</th>
                        <th className="py-3 px-4">Fecha</th>
                        <th className="py-3 px-4 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#30363d]">
                      {payments.map((p) => {
                        const isPending = p.status === 'PENDING';
                        const isApproved = p.status === 'APPROVED';

                        return (
                          <tr key={p.id} className="hover:bg-[#1f242c] transition-colors">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-white">
                                {p.user?.name || 'Usuario'}
                              </div>
                              <div className="text-[11px] text-zinc-400 font-mono">
                                {p.user?.email || 'N/A'}
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#0d1117] border border-[#30363d] text-zinc-300">
                                {p.method}
                              </span>
                            </td>

                            <td className="py-3 px-4 font-mono font-bold text-white">
                              ${p.amountUsd ?? p.amount ?? 0} USD
                            </td>

                            <td className="py-3 px-4 text-zinc-300 max-w-[200px]">
                              {p.reference && (
                                <div className="truncate font-mono text-[11px] text-amber-300" title={p.reference}>
                                  Ref: {p.reference}
                                </div>
                              )}
                              {p.cryptoTxHash && (
                                <div className="truncate font-mono text-[10px] text-amber-300" title={p.cryptoTxHash}>
                                  Tx: {p.cryptoTxHash}
                                </div>
                              )}
                              {p.senderInfo && (
                                <div className="truncate text-[11px] text-zinc-400" title={p.senderInfo}>
                                  {p.senderInfo}
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                                  isPending
                                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                    : isApproved
                                    ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                                    : 'bg-red-400/20 text-red-300 border border-red-400/40'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-zinc-400 font-mono text-[11px]">
                              {new Date(p.createdAt).toLocaleDateString()}
                            </td>

                            <td className="py-3 px-4 text-right">
                              {isPending ? (
                                <button
                                  onClick={() => handleApprove(p.id)}
                                  disabled={processingId === p.id}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{processingId === p.id ? 'Aprobando...' : 'Aprobar'}</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-zinc-500 font-medium">
                                  {isApproved ? 'Completado' : 'Rechazado'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: SOLICITUDES DE MÓDULOS */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            {/* Header y Filtro */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#161b22] p-4 rounded-2xl border border-[#30363d]">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>Pedidos de Funcionalidades & Módulos</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Revisa los requerimientos enviados por los usuarios y responde directamente a su panel
                </p>
              </div>

              {/* Filtro por estado */}
              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-zinc-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-[#0d1117] border border-[#30363d] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                >
                  <option value="ALL">Todos los estados</option>
                  <option value="PENDING">Pendientes de Revisión</option>
                  <option value="IN_PROGRESS">En Desarrollo</option>
                  <option value="COMPLETED">Completados</option>
                  <option value="REJECTED">Descartados</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-zinc-400 text-xs space-y-2 bg-[#161b22] rounded-2xl border border-[#30363d]">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-purple-400" />
                <p>Cargando solicitudes...</p>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="p-12 text-center text-zinc-400 text-xs space-y-2 bg-[#161b22] rounded-2xl border border-[#30363d]">
                <MessageSquare className="w-8 h-8 mx-auto text-zinc-600" />
                <p>No se encontraron solicitudes con el filtro actual.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredRequests.map((req) => {
                  const currentStatus = statuses[req.id] || req.status;
                  const currentReply = replies[req.id] !== undefined ? replies[req.id] : (req.adminReply || '');
                  const isProcessing = processingId === req.id;

                  return (
                    <div
                      key={req.id}
                      className="bg-[#161b22] border border-[#30363d] rounded-2xl p-5 space-y-4 shadow-xl"
                    >
                      {/* Cabecera de la solicitud */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#30363d]">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-black text-white">{req.title}</h3>
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#0d1117] border border-[#30363d] text-zinc-300">
                              {req.user?.name || req.user?.email}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-400/20 text-amber-300">
                              Plan {req.user?.plan || 'FREE'}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-zinc-400 block mt-1">
                            Enviado el {new Date(req.createdAt).toLocaleDateString('es-AR', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        {/* Selector de Estado */}
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="text-[11px] font-bold text-zinc-400">Estado:</label>
                          <select
                            value={currentStatus}
                            onChange={(e) =>
                              setStatuses({
                                ...statuses,
                                [req.id]: e.target.value as any,
                              })
                            }
                            className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                              currentStatus === 'PENDING'
                                ? 'bg-amber-950/40 text-amber-300 border-amber-500/40'
                                : currentStatus === 'IN_PROGRESS'
                                ? 'bg-blue-950/40 text-blue-300 border-blue-500/40'
                                : currentStatus === 'COMPLETED'
                                ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40'
                                : 'bg-red-950/40 text-red-300 border-red-500/40'
                            }`}
                          >
                            <option value="PENDING">En Revisión (PENDING)</option>
                            <option value="IN_PROGRESS">En Desarrollo (IN_PROGRESS)</option>
                            <option value="COMPLETED">Completado / Listo (COMPLETED)</option>
                            <option value="REJECTED">Descartado (REJECTED)</option>
                          </select>
                        </div>
                      </div>

                      {/* Descripción del requerimiento */}
                      <div className="p-3.5 bg-[#0d1117] rounded-xl border border-[#30363d]/80 text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                        {req.description}
                      </div>

                      {/* Respuesta del Administrador */}
                      <div className="space-y-2 pt-1">
                        <label className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Tu respuesta para el usuario:</span>
                        </label>
                        <textarea
                          rows={2}
                          value={currentReply}
                          onChange={(e) =>
                            setReplies({
                              ...replies,
                              [req.id]: e.target.value,
                            })
                          }
                          placeholder="Escribe una respuesta o aviso al usuario (ej: 'Módulo en desarrollo, estará disponible el lunes', o 'Ya puedes crearlo usando campos de tipo fecha')..."
                          className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500 transition-all resize-none leading-relaxed"
                        />
                      </div>

                      {/* Botón Guardar Cambios */}
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleUpdateRequest(req.id)}
                          disabled={isProcessing}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
                        >
                          {isProcessing ? (
                            <span>Guardando...</span>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>Guardar Estado & Respuesta</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSubscriptionsPage;
