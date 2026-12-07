import React, { useState, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  HelpCircle,
  ChevronRight,
  RefreshCw,
  FolderPlus
} from 'lucide-react';
import { api, type ModuleRequest } from '../../api/client';

interface ModuleRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRequestSubmitted?: () => void;
}

export const ModuleRequestModal: React.FC<ModuleRequestModalProps> = ({
  isOpen,
  onClose,
  onRequestSubmitted,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [myRequests, setMyRequests] = useState<ModuleRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchMyRequests = async () => {
    setLoading(true);
    try {
      const res = await api.getMyModuleRequests();
      setMyRequests(res || []);
    } catch (e: any) {
      console.warn('Error fetching requests:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchMyRequests();
      setTitle('');
      setDescription('');
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!title.trim() || !description.trim()) {
      setError('Por favor completa tanto el título como la descripción de la solicitud.');
      return;
    }

    setSubmitting(true);
    try {
      await api.createModuleRequest({
        title: title.trim(),
        description: description.trim(),
      });
      setSuccessMsg('¡Solicitud enviada con éxito! El administrador la revisará a la brevedad.');
      setTitle('');
      setDescription('');
      await fetchMyRequests();
      if (onRequestSubmitted) onRequestSubmitted();
    } catch (err: any) {
      setError(err.message || 'Error al enviar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
            <Clock className="w-3 h-3" />
            <span>En Revisión</span>
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/40">
            <RefreshCw className="w-3 h-3 animate-spin" />
            <span>En Desarrollo</span>
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            <CheckCircle2 className="w-3 h-3" />
            <span>Completado</span>
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-red-500/20 text-red-300 border border-red-500/40">
            <AlertCircle className="w-3 h-3" />
            <span>Descartado</span>
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-zinc-700 text-zinc-300">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-[#121215] border border-[#27272A] w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#27272A] bg-[#18181B]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Solicitud de Módulos al Administrador
              </h2>
              <p className="text-xs text-zinc-400">
                Pide funcionalidades o módulos a medida para tu flujo de trabajo
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-red-950/60 border border-red-700/80 rounded-xl text-red-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-950/60 border border-emerald-700/80 rounded-xl text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Formulario */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">
                Título del Módulo o Función *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Facturación y Comprobantes AFIP, Módulo de Inventario con Códigos, etc."
                className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500 transition-all font-medium"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-300">
                Descripción detallada del requerimiento *
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                placeholder="Explica qué datos específicos necesitas registrar, qué automatizaciones o cálculos esperas, o cómo te gustaría que se integre con tu calendario o tablero..."
                className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500 transition-all font-medium resize-none leading-relaxed"
                required
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-zinc-500">
                El administrador recibirá tu pedido directamente en su panel de control.
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {submitting ? (
                  <span>Enviando...</span>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Enviar Solicitud</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Historial de Mis Solicitudes */}
          <div className="pt-6 border-t border-[#27272A] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-purple-400" />
                <span>Mis Solicitudes Anteriores</span>
                <span className="text-[10px] text-zinc-400 font-mono">({myRequests.length})</span>
              </h3>
              <button
                type="button"
                onClick={fetchMyRequests}
                className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>

            {loading ? (
              <div className="py-6 text-center text-xs text-zinc-500">
                Cargando solicitudes...
              </div>
            ) : myRequests.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#18181B] border border-[#27272A] text-center text-xs text-zinc-500">
                No has enviado ninguna solicitud aún.
              </div>
            ) : (
              <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                {myRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-white text-xs">{req.title}</h4>
                        <span className="text-[10px] font-mono text-zinc-500">
                          {new Date(req.createdAt).toLocaleDateString('es-AR', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {getStatusBadge(req.status)}
                    </div>

                    <p className="text-zinc-300 text-xs whitespace-pre-wrap leading-relaxed">
                      {req.description}
                    </p>

                    {req.adminReply && (
                      <div className="mt-2.5 p-2.5 rounded-lg bg-purple-950/30 border border-purple-500/30 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-purple-300">
                          <MessageSquare className="w-3 h-3" />
                          <span>Respuesta del Administrador:</span>
                        </div>
                        <p className="text-xs text-purple-100 whitespace-pre-wrap">
                          {req.adminReply}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
