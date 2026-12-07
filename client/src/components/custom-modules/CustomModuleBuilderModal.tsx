import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Folder,
  Briefcase,
  Users,
  DollarSign,
  Activity,
  Wrench,
  Package,
  Car,
  Shield,
  Target,
  Database,
  Dumbbell,
  Sparkles,
  ShoppingBag,
  Layers,
  HelpCircle,
  Check,
  Type,
  Hash,
  Calendar,
  FileText,
  CheckSquare
} from 'lucide-react';
import { api, type CustomModule, type CustomFieldDefinition } from '../../api/client';

interface CustomModuleBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onModuleSaved: (module: CustomModule) => void;
  onOpenModuleRequest?: () => void;
  initialModule?: CustomModule | null;
}

export const ICON_OPTIONS = [
  { id: 'folder', label: 'Carpeta', icon: Folder },
  { id: 'briefcase', label: 'Trabajo', icon: Briefcase },
  { id: 'users', label: 'Clientes / Personas', icon: Users },
  { id: 'dollar-sign', label: 'Finanzas', icon: DollarSign },
  { id: 'activity', label: 'Actividad', icon: Activity },
  { id: 'dumbbell', label: 'Fitness', icon: Dumbbell },
  { id: 'wrench', label: 'Mantenimiento', icon: Wrench },
  { id: 'package', label: 'Inventario', icon: Package },
  { id: 'car', label: 'Vehículos', icon: Car },
  { id: 'shield', label: 'Seguridad / Legal', icon: Shield },
  { id: 'target', label: 'Metas / OKRs', icon: Target },
  { id: 'database', label: 'Base de Datos', icon: Database },
  { id: 'shopping-bag', label: 'Compras', icon: ShoppingBag },
  { id: 'layers', label: 'Proyectos', icon: Layers },
];

export const COLOR_OPTIONS = [
  { id: '#3b82f6', label: 'Azul', bg: 'bg-blue-500' },
  { id: '#10b981', label: 'Verde Esmeralda', bg: 'bg-emerald-500' },
  { id: '#8b5cf6', label: 'Violeta', bg: 'bg-purple-500' },
  { id: '#f59e0b', label: 'Ámbar', bg: 'bg-amber-500' },
  { id: '#ef4444', label: 'Rojo', bg: 'bg-red-500' },
  { id: '#ec4899', label: 'Rosa', bg: 'bg-pink-500' },
  { id: '#06b6d4', label: 'Cian', bg: 'bg-cyan-500' },
  { id: '#64748b', label: 'Pizarra', bg: 'bg-slate-500' },
];

export const FIELD_TYPE_OPTIONS: Array<{
  type: CustomFieldDefinition['type'];
  label: string;
  desc: string;
  icon: any;
}> = [
  { type: 'TEXT', label: 'Texto corto', desc: 'Nombres, códigos, categorías', icon: Type },
  { type: 'NUMBER', label: 'Número / Valor', desc: 'Montos, cantidades, medidas', icon: Hash },
  { type: 'DATE', label: 'Fecha', desc: 'Vencimientos, citas, eventos', icon: Calendar },
  { type: 'NOTE', label: 'Nota / Detalle', desc: 'Descripciones extensas o notas', icon: FileText },
  { type: 'CHECKBOX', label: 'Casilla Sí/No', desc: 'Estados completado/pendiente', icon: CheckSquare },
];

export const TEMPLATES = [
  {
    name: 'Clientes & Prospectos',
    icon: 'users',
    color: '#3b82f6',
    fields: [
      { key: 'name', label: 'Nombre Completo / Empresa', type: 'TEXT', required: true },
      { key: 'contact', label: 'Teléfono / Email', type: 'TEXT', required: false },
      { key: 'deal_value', label: 'Valor Estimado ($)', type: 'NUMBER', required: false },
      { key: 'follow_up', label: 'Próximo Contacto', type: 'DATE', required: false },
      { key: 'is_active', label: 'Cliente Activo', type: 'CHECKBOX', required: false },
      { key: 'notes', label: 'Notas / Requerimientos', type: 'NOTE', required: false },
    ],
  },
  {
    name: 'Vehículos & Flota',
    icon: 'car',
    color: '#f59e0b',
    fields: [
      { key: 'plate', label: 'Patente / Matrícula', type: 'TEXT', required: true },
      { key: 'model', label: 'Marca y Modelo', type: 'TEXT', required: true },
      { key: 'mileage', label: 'Kilometraje Actual', type: 'NUMBER', required: false },
      { key: 'next_service', label: 'Próximo Service / VTV', type: 'DATE', required: false },
      { key: 'insured', label: 'Seguro al Día', type: 'CHECKBOX', required: false },
      { key: 'observations', label: 'Detalles y Observaciones', type: 'NOTE', required: false },
    ],
  },
  {
    name: 'Registro de Finanzas / Cobros',
    icon: 'dollar-sign',
    color: '#10b981',
    fields: [
      { key: 'concept', label: 'Concepto / Cliente', type: 'TEXT', required: true },
      { key: 'amount', label: 'Monto ($)', type: 'NUMBER', required: true },
      { key: 'due_date', label: 'Fecha Límite / Cobro', type: 'DATE', required: false },
      { key: 'is_paid', label: 'Cobrado / Liquidado', type: 'CHECKBOX', required: false },
      { key: 'receipt_notes', label: 'Comprobante / Notas', type: 'NOTE', required: false },
    ],
  },
];

export const CustomModuleBuilderModal: React.FC<CustomModuleBuilderModalProps> = ({
  isOpen,
  onClose,
  onModuleSaved,
  onOpenModuleRequest,
  initialModule,
}) => {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('folder');
  const [color, setColor] = useState('#3b82f6');
  const [fields, setFields] = useState<CustomFieldDefinition[]>([
    { key: 'title', label: 'Título / Nombre', type: 'TEXT', required: true },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialModule) {
      setName(initialModule.name);
      setIcon(initialModule.icon || 'folder');
      setColor(initialModule.color || '#3b82f6');
      try {
        const parsed = JSON.parse(initialModule.schemaJson);
        setFields(Array.isArray(parsed) && parsed.length > 0 ? parsed : [{ key: 'title', label: 'Título', type: 'TEXT', required: true }]);
      } catch {
        setFields([{ key: 'title', label: 'Título', type: 'TEXT', required: true }]);
      }
    } else {
      setName('');
      setIcon('folder');
      setColor('#3b82f6');
      setFields([
        { key: 'title', label: 'Título / Nombre', type: 'TEXT', required: true },
        { key: 'status', label: 'Completado', type: 'CHECKBOX', required: false },
        { key: 'notes', label: 'Notas', type: 'NOTE', required: false },
      ]);
    }
    setError(null);
  }, [initialModule, isOpen]);

  if (!isOpen) return null;

  const handleAddField = () => {
    const nextIndex = fields.length + 1;
    setFields([
      ...fields,
      {
        key: `campo_${nextIndex}`,
        label: `Campo ${nextIndex}`,
        type: 'TEXT',
        required: false,
      },
    ]);
  };

  const handleRemoveField = (index: number) => {
    if (fields.length <= 1) {
      setError('El módulo debe tener al menos un campo.');
      return;
    }
    setFields(fields.filter((_, i) => i !== index));
  };

  const handleFieldChange = (index: number, key: keyof CustomFieldDefinition, value: any) => {
    const updated = [...fields];
    if (key === 'label') {
      const currentAutoKey = updated[index].label.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').substring(0, 20);
      const isKeyDefault = !updated[index].key || updated[index].key.startsWith('campo_') || updated[index].key === currentAutoKey;
      updated[index].label = value;
      if (isKeyDefault) {
        updated[index].key = value.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').substring(0, 20) || `campo_${index + 1}`;
      }
    } else {
      (updated[index] as any)[key] = value;
    }
    setFields(updated);
  };

  const applyTemplate = (tpl: typeof TEMPLATES[0]) => {
    setName(tpl.name);
    setIcon(tpl.icon);
    setColor(tpl.color);
    setFields(tpl.fields.map(f => ({ ...f, type: f.type as CustomFieldDefinition['type'] })));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Por favor ingresa un nombre para el módulo.');
      return;
    }

    if (fields.length === 0) {
      setError('Debes agregar al menos un campo al módulo.');
      return;
    }

    // Asegurar keys únicas
    const keysSeen = new Set<string>();
    for (const f of fields) {
      if (!f.label.trim()) {
        setError('Todos los campos deben tener una etiqueta/nombre.');
        return;
      }
      const safeKey = f.key?.trim() || f.label.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 20) || 'campo';
      if (keysSeen.has(safeKey)) {
        setError(`Hay campos duplicados con el identificador "${safeKey}". Cámbiales el nombre.`);
        return;
      }
      keysSeen.add(safeKey);
    }

    setLoading(true);
    try {
      if (initialModule) {
        const updated = await api.updateCustomModule(initialModule.id, {
          name: name.trim(),
          icon,
          color,
          schemaJson: fields,
        });
        onModuleSaved(updated);
      } else {
        const created = await api.createCustomModule({
          name: name.trim(),
          icon,
          color,
          schemaJson: fields,
        });
        onModuleSaved(created);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al guardar el módulo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-[#121215] border border-[#27272A] w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#27272A] bg-[#18181B]">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md transition-all"
              style={{ backgroundColor: color }}
            >
              {(() => {
                const SelectedIcon = ICON_OPTIONS.find((i) => i.id === icon)?.icon || Folder;
                return <SelectedIcon className="w-5 h-5" />;
              })()}
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                {initialModule ? 'Editar Módulo Personalizado' : 'Constructor de Módulo Personalizado'}
              </h2>
              <p className="text-xs text-zinc-400">
                Diseña tu estructura de datos sin depender de código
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-red-950/60 border border-red-700/80 rounded-xl text-red-200 text-xs">
              {error}
            </div>
          )}

          {/* Plantillas Rápidas (solo si es nuevo) */}
          {!initialModule && (
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Plantillas Rápidas Preconfiguradas:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="p-2.5 rounded-xl bg-[#18181B] border border-[#27272A] hover:border-zinc-500 text-left transition-all hover:bg-zinc-800/60 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: tpl.color }} />
                      <span className="text-xs font-bold text-white truncate">{tpl.name}</span>
                    </div>
                    <span className="text-[10px] text-zinc-400 block mt-1">
                      {tpl.fields.length} campos listos
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Nombre del Módulo */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-300">Nombre del Módulo *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Clientes, Vehículos, Entrenamiento, Contratos..."
              className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition-all font-medium"
              required
            />
          </div>

          {/* Selector de Icono y Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Icono */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-300">Ícono representativo</label>
              <div className="grid grid-cols-7 gap-1.5 bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
                {ICON_OPTIONS.map((item) => {
                  const ItemIcon = item.icon;
                  const isSelected = icon === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setIcon(item.id)}
                      className={`p-2 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                      }`}
                      title={item.label}
                    >
                      <ItemIcon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-300">Color distintivo</label>
              <div className="grid grid-cols-8 gap-1.5 bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] items-center">
                {COLOR_OPTIONS.map((c) => {
                  const isSelected = color === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.id)}
                      className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center ${c.bg} ${
                        isSelected ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                      title={c.label}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Constructor de Campos Dinámicos */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>Campos de Datos del Módulo</span>
                  <span className="text-[10px] text-zinc-400 font-normal">({fields.length})</span>
                </label>
                <p className="text-[11px] text-zinc-400">
                  Define qué información registrarás en cada elemento
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddField}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 text-xs font-semibold transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar Campo</span>
              </button>
            </div>

            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {fields.map((field, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-[#18181B] border border-[#27272A] rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                >
                  {/* Nombre del campo */}
                  <div className="flex-1 min-w-[140px]">
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => handleFieldChange(idx, 'label', e.target.value)}
                      placeholder="Nombre del campo"
                      className="w-full bg-[#121215] border border-[#27272A] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 font-medium"
                      required
                    />
                  </div>

                  {/* Tipo de dato */}
                  <div className="w-full sm:w-[160px]">
                    <select
                      value={field.type}
                      onChange={(e) => handleFieldChange(idx, 'type', e.target.value)}
                      className="w-full bg-[#121215] border border-[#27272A] rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      {FIELD_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.type} value={opt.type}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Obligatorio toggle */}
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 select-none px-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={field.required || false}
                      onChange={(e) => handleFieldChange(idx, 'required', e.target.checked)}
                      className="rounded border-zinc-700 bg-zinc-800 text-blue-500 focus:ring-0"
                    />
                    <span>Requerido</span>
                  </label>

                  {/* Eliminar campo */}
                  <button
                    type="button"
                    onClick={() => handleRemoveField(idx)}
                    className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-red-950/20 transition-all self-end sm:self-center cursor-pointer"
                    title="Eliminar campo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Aviso de Solicitud al Admin */}
          {onOpenModuleRequest && (
            <div className="p-3.5 bg-purple-950/20 border border-purple-500/20 rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                <p className="text-xs text-purple-200">
                  ¿Necesitas un módulo más avanzado o automatizaciones complejas?
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenModuleRequest();
                }}
                className="text-xs font-bold text-purple-300 hover:text-white underline cursor-pointer shrink-0"
              >
                Solicitar al Admin
              </button>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#27272A]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? (
                <span>Guardando...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{initialModule ? 'Actualizar Módulo' : 'Crear Módulo'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
