import React, { useState, useEffect, useMemo } from 'react';
import {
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
  ShoppingBag,
  Layers,
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  Calendar,
  CheckSquare,
  Square,
  FileText,
  X,
  Check,
  MoreVertical,
  Settings,
  Sparkles,
  ArrowUpDown
} from 'lucide-react';
import {
  api,
  type CustomModule,
  type CustomModuleItem,
  type CustomFieldDefinition
} from '../../api/client';
import { ICON_OPTIONS } from './CustomModuleBuilderModal';

interface CustomModuleViewProps {
  moduleId: string;
  onEditModule: (mod: CustomModule) => void;
  onModuleDeleted: (moduleId: string) => void;
  onOpenModuleRequest?: () => void;
}

export const CustomModuleView: React.FC<CustomModuleViewProps> = ({
  moduleId,
  onEditModule,
  onModuleDeleted,
  onOpenModuleRequest,
}) => {
  const [module, setModule] = useState<CustomModule | null>(null);
  const [items, setItems] = useState<CustomModuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CustomModuleItem | null>(null);
  const [itemFormData, setItemFormData] = useState<Record<string, any>>({});
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [itemModalError, setItemModalError] = useState<string | null>(null);
  const [isDeletingModule, setIsDeletingModule] = useState(false);

  const fetchModuleData = async () => {
    setLoading(true);
    try {
      const data = await api.getCustomModule(moduleId);
      setModule(data);
      setItems(data.items || []);
    } catch (err: any) {
      console.error('Error fetching custom module:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModuleData();
  }, [moduleId]);

  // Parse schemaJson safely
  const schemaFields: CustomFieldDefinition[] = useMemo(() => {
    if (!module?.schemaJson) return [];
    try {
      const parsed = JSON.parse(module.schemaJson);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [module?.schemaJson]);

  // Filter items based on search query
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter((item) => {
      try {
        const data = JSON.parse(item.dataJson);
        return Object.values(data).some((val) =>
          String(val).toLowerCase().includes(q)
        );
      } catch {
        return false;
      }
    });
  }, [items, searchQuery]);

  // Find module icon
  const ModuleIconComponent = useMemo(() => {
    const found = ICON_OPTIONS.find((i) => i.id === module?.icon);
    return found ? found.icon : Folder;
  }, [module?.icon]);

  // Open item modal for creation or edit
  const handleOpenCreateItem = () => {
    setEditingItem(null);
    const initial: Record<string, any> = {};
    schemaFields.forEach((f) => {
      initial[f.key] = f.type === 'CHECKBOX' ? false : '';
    });
    setItemFormData(initial);
    setItemModalError(null);
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: CustomModuleItem) => {
    setEditingItem(item);
    try {
      const parsed = JSON.parse(item.dataJson);
      setItemFormData(parsed || {});
    } catch {
      setItemFormData({});
    }
    setItemModalError(null);
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemModalError(null);

    // Validate required fields
    for (const f of schemaFields) {
      if (f.required && (itemFormData[f.key] === undefined || itemFormData[f.key] === '')) {
        setItemModalError(`El campo "${f.label}" es obligatorio.`);
        return;
      }
    }

    // Determine dueDate if any field is of type DATE
    const dateField = schemaFields.find((f) => f.type === 'DATE');
    const dueDate = dateField && itemFormData[dateField.key] ? itemFormData[dateField.key] : null;

    setIsSavingItem(true);
    try {
      if (editingItem) {
        const updated = await api.updateCustomModuleItem(moduleId, editingItem.id, {
          dataJson: itemFormData,
          dueDate,
        });
        setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      } else {
        const created = await api.addCustomModuleItem(moduleId, {
          dataJson: itemFormData,
          dueDate,
        });
        setItems((prev) => [created, ...prev]);
      }
      setIsItemModalOpen(false);
    } catch (err: any) {
      setItemModalError(err.message || 'Error al guardar el registro.');
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!window.confirm('¿Eliminar este registro?')) return;
    try {
      await api.deleteCustomModuleItem(moduleId, itemId);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
    } catch (err: any) {
      alert(err.message || 'Error al eliminar el registro.');
    }
  };

  const handleToggleCheckbox = async (item: CustomModuleItem, fieldKey: string) => {
    try {
      const currentData = JSON.parse(item.dataJson);
      const nextValue = !currentData[fieldKey];
      const updatedData = { ...currentData, [fieldKey]: nextValue };

      // Optimistic update
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, dataJson: JSON.stringify(updatedData) } : it
        )
      );

      await api.updateCustomModuleItem(moduleId, item.id, {
        dataJson: updatedData,
      });
    } catch (err: any) {
      console.error('Error toggling checkbox:', err);
      fetchModuleData();
    }
  };

  const handleDeleteModule = async () => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar el módulo "${module?.name}" y todos sus registros? Esta acción no se puede deshacer.`)) {
      return;
    }
    setIsDeletingModule(true);
    try {
      await api.deleteCustomModule(moduleId);
      onModuleDeleted(moduleId);
    } catch (err: any) {
      alert(err.message || 'Error al eliminar el módulo.');
      setIsDeletingModule(false);
    }
  };

  if (loading && !module) {
    return (
      <div className="max-w-[1600px] mx-auto p-6 flex flex-col items-center justify-center min-h-[300px] text-zinc-400 text-xs">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-700 border-t-white animate-spin mb-3" />
        <p>Cargando módulo...</p>
      </div>
    );
  }

  if (!module) {
    return (
      <div className="max-w-xl mx-auto my-14 p-8 rounded-3xl bg-[#121215] border border-[#27272A] text-center space-y-4">
        <p className="text-zinc-400 text-xs">Módulo no encontrado o eliminado.</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto p-4 sm:p-6 space-y-6 bg-[#09090B] text-white">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#27272A]">
        <div className="flex items-center gap-3.5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg transition-transform hover:scale-105"
            style={{ backgroundColor: module.color || '#3b82f6' }}
          >
            <ModuleIconComponent className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {module.name}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#18181B] text-zinc-300 border border-[#27272A]">
                {items.length} {items.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Módulo dinámico personalizado • {schemaFields.length} campos definidos
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            onClick={handleOpenCreateItem}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg transition-all cursor-pointer flex items-center gap-2 hover:opacity-95"
            style={{ backgroundColor: module.color || '#3b82f6' }}
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Registro</span>
          </button>

          <button
            onClick={() => onEditModule(module)}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#18181B] border border-[#27272A] hover:border-zinc-500 text-zinc-300 hover:text-white transition-all cursor-pointer flex items-center gap-1.5"
            title="Editar nombre, ícono y campos"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Estructura</span>
          </button>

          <button
            onClick={handleDeleteModule}
            disabled={isDeletingModule}
            className="p-2 rounded-xl text-xs font-semibold bg-[#18181B] border border-[#27272A] hover:border-red-800 text-zinc-500 hover:text-red-400 transition-all cursor-pointer"
            title="Eliminar módulo"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#121215] p-3 rounded-2xl border border-[#27272A]">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar en todos los campos..."
            className="w-full bg-[#18181B] border border-[#27272A] rounded-xl pl-9 pr-3.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto text-xs text-zinc-400 font-mono">
          <span>Mostrando {filteredItems.length} de {items.length}</span>
          {onOpenModuleRequest && (
            <button
              onClick={onOpenModuleRequest}
              className="ml-3 text-[11px] text-purple-400 hover:text-purple-300 flex items-center gap-1 font-semibold cursor-pointer"
              title="Solicitar mejoras al Administrador"
            >
              <Sparkles className="w-3 h-3" />
              <span>Pedir función a medida</span>
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Data Table */}
      {filteredItems.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-[#121215] border border-[#27272A] space-y-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto text-white shadow-sm"
            style={{ backgroundColor: `${module.color}30`, color: module.color }}
          >
            <ModuleIconComponent className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-white">
            {searchQuery ? 'No se encontraron resultados' : `Sin registros en "${module.name}"`}
          </h3>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto">
            {searchQuery
              ? 'Prueba con otra palabra clave o limpia el filtro de búsqueda.'
              : 'Empieza a cargar información agregando tu primer registro dinámico.'}
          </p>
          {!searchQuery && (
            <button
              onClick={handleOpenCreateItem}
              className="mt-2 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg transition-all cursor-pointer inline-flex items-center gap-2"
              style={{ backgroundColor: module.color || '#3b82f6' }}
            >
              <Plus className="w-4 h-4" />
              <span>Agregar primer registro</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[#121215] border border-[#27272A] rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#27272A] bg-[#18181B] text-zinc-400 text-[11px] font-mono uppercase">
                  {schemaFields.map((field) => (
                    <th key={field.key} className="py-3 px-4 font-semibold">
                      {field.label}
                    </th>
                  ))}
                  <th className="py-3 px-4 font-semibold">Fecha Creado</th>
                  <th className="py-3 px-4 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]">
                {filteredItems.map((item) => {
                  let itemData: Record<string, any> = {};
                  try {
                    itemData = JSON.parse(item.dataJson);
                  } catch {
                    itemData = {};
                  }

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#18181B]/60 transition-colors group"
                    >
                      {schemaFields.map((field) => {
                        const val = itemData[field.key];

                        if (field.type === 'CHECKBOX') {
                          const isChecked = !!val;
                          return (
                            <td key={field.key} className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleToggleCheckbox(item, field.key)}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                                  isChecked
                                    ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-zinc-800/40 text-zinc-400 border border-zinc-700/40 hover:text-white'
                                }`}
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 text-zinc-500" />
                                )}
                                <span>{isChecked ? 'Sí' : 'No'}</span>
                              </button>
                            </td>
                          );
                        }

                        if (field.type === 'DATE') {
                          return (
                            <td key={field.key} className="py-3 px-4 whitespace-nowrap font-mono text-zinc-300">
                              {val ? (
                                <span className="inline-flex items-center gap-1.5 bg-[#18181B] px-2 py-0.5 rounded border border-[#27272A] text-[11px]">
                                  <Calendar className="w-3 h-3 text-zinc-400" />
                                  <span>{val}</span>
                                </span>
                              ) : (
                                <span className="text-zinc-600">—</span>
                              )}
                            </td>
                          );
                        }

                        if (field.type === 'NUMBER') {
                          return (
                            <td key={field.key} className="py-3 px-4 whitespace-nowrap font-mono font-bold text-white">
                              {val !== undefined && val !== '' ? (
                                <span>{val}</span>
                              ) : (
                                <span className="text-zinc-600">—</span>
                              )}
                            </td>
                          );
                        }

                        if (field.type === 'NOTE') {
                          return (
                            <td key={field.key} className="py-3 px-4 max-w-xs text-zinc-300 truncate" title={val}>
                              {val ? (
                                <span className="inline-flex items-center gap-1">
                                  <FileText className="w-3 h-3 text-zinc-500 shrink-0" />
                                  <span className="truncate">{val}</span>
                                </span>
                              ) : (
                                <span className="text-zinc-600">—</span>
                              )}
                            </td>
                          );
                        }

                        // Default TEXT
                        return (
                          <td key={field.key} className="py-3 px-4 font-medium text-white max-w-sm truncate">
                            {val !== undefined && val !== '' ? val : <span className="text-zinc-600">—</span>}
                          </td>
                        );
                      })}

                      {/* Fecha de creación */}
                      <td className="py-3 px-4 font-mono text-zinc-500 text-[10px] whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleDateString('es-AR', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </td>

                      {/* Acciones */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => handleOpenEditItem(item)}
                            className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Editar registro"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-red-950/20 transition-colors cursor-pointer"
                            title="Eliminar registro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dynamic Item Form Modal */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#121215] border border-[#27272A] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#27272A] bg-[#18181B]">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
                  style={{ backgroundColor: module.color || '#3b82f6' }}
                >
                  <ModuleIconComponent className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {editingItem ? 'Editar Registro' : `Nuevo Registro en ${module.name}`}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Completa los campos dinámicos definidos
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsItemModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-6 space-y-4 overflow-y-auto flex-1">
              {itemModalError && (
                <div className="p-3 bg-red-950/60 border border-red-700/80 rounded-xl text-red-200 text-xs">
                  {itemModalError}
                </div>
              )}

              {schemaFields.map((field) => {
                const val = itemFormData[field.key];

                if (field.type === 'CHECKBOX') {
                  return (
                    <div key={field.key} className="flex items-center justify-between p-3 bg-[#18181B] rounded-xl border border-[#27272A]">
                      <span className="text-xs font-bold text-zinc-300">
                        {field.label} {field.required && '*'}
                      </span>
                      <input
                        type="checkbox"
                        checked={!!val}
                        onChange={(e) =>
                          setItemFormData({ ...itemFormData, [field.key]: e.target.checked })
                        }
                        className="w-4 h-4 rounded border-zinc-700 bg-zinc-800 text-blue-500 focus:ring-0 cursor-pointer"
                      />
                    </div>
                  );
                }

                if (field.type === 'NOTE') {
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <label className="text-xs font-bold text-zinc-300">
                        {field.label} {field.required && '*'}
                      </label>
                      <textarea
                        rows={3}
                        value={val || ''}
                        onChange={(e) =>
                          setItemFormData({ ...itemFormData, [field.key]: e.target.value })
                        }
                        placeholder={`Ingresa ${field.label.toLowerCase()}...`}
                        className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition-all font-medium resize-none"
                        required={field.required}
                      />
                    </div>
                  );
                }

                if (field.type === 'DATE') {
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <label className="text-xs font-bold text-zinc-300">
                        {field.label} {field.required && '*'}
                      </label>
                      <input
                        type="date"
                        value={val || ''}
                        onChange={(e) =>
                          setItemFormData({ ...itemFormData, [field.key]: e.target.value })
                        }
                        className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500 transition-all font-medium"
                        required={field.required}
                      />
                    </div>
                  );
                }

                if (field.type === 'NUMBER') {
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <label className="text-xs font-bold text-zinc-300">
                        {field.label} {field.required && '*'}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={val !== undefined ? val : ''}
                        onChange={(e) =>
                          setItemFormData({ ...itemFormData, [field.key]: e.target.value })
                        }
                        placeholder="0"
                        className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition-all font-mono font-medium"
                        required={field.required}
                      />
                    </div>
                  );
                }

                // Default TEXT
                return (
                  <div key={field.key} className="space-y-1.5">
                    <label className="text-xs font-bold text-zinc-300">
                      {field.label} {field.required && '*'}
                    </label>
                    <input
                      type="text"
                      value={val || ''}
                      onChange={(e) =>
                        setItemFormData({ ...itemFormData, [field.key]: e.target.value })
                      }
                      placeholder={`Ingresa ${field.label.toLowerCase()}...`}
                      className="w-full bg-[#18181B] border border-[#27272A] rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition-all font-medium"
                      required={field.required}
                    />
                  </div>
                );
              })}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  disabled={isSavingItem}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingItem}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white shadow-lg transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
                  style={{ backgroundColor: module.color || '#3b82f6' }}
                >
                  {isSavingItem ? (
                    <span>Guardando...</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{editingItem ? 'Actualizar Registro' : 'Crear Registro'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
