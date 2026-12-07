import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  GraduationCap,
  Calendar,
  Clock,
  BookOpen,
  AlertCircle,
  Plus,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  Check,
  Search,
  Sparkles,
} from 'lucide-react';
import { api, fetchApi, getScopedStorageKey } from '../../api/client';
import {
  getArgentinaExamDiffDays,
  formatExamCountdownLabel,
  formatCalendarDateEs,
  extractCalendarDateStr,
  addDaysToDateStr,
  getArgentinaTodayStr,
} from '../../utils/argentinaDate';

export type ModalType = 'SYLLABUS' | 'EDIT_COURSE' | 'ADD_EXAM' | 'EDIT_EXAM' | null;

export interface ExamItem {
  id: string;
  title: string;
  date: string;
  dateFormatted: string;
  daysRemaining: number;
  countdownLabel: string;
  weight: number;
  isCritical: boolean;
}

export interface ClassSchedule {
  id: string;
  day: string;
  time: string;
  shift: 'Mañana' | 'Tarde' | 'Noche';
}

export interface UnitTopic {
  id: string;
  title: string;
  completed: boolean;
}

export interface SubjectUnit {
  id: string;
  unitNumber: number;
  title: string;
  topics: UnitTopic[];
}

export interface AcademicSubject {
  id: string;
  name: string;
  code?: string;
  statusBadge: string;
  progressPerc: number;
  completedTopicsCount: number;
  totalTopicsCount: number;
  schedules: ClassSchedule[];
  exams: ExamItem[];
  units: SubjectUnit[];
  syllabus?: Array<{ id: number; title: string; completed: boolean }>;
  priorityWeight: number;
  color?: string;
}

export const getDefaultTopicsForSubject = (
  _subjectName: string
): Array<{ id: number; title: string; completed: boolean }> => {
  return [
    { id: 1, title: 'Unidad 1: Conceptos Fundamentales', completed: false },
    { id: 2, title: 'Unidad 2: Práctica y Aplicación', completed: false },
    { id: 3, title: 'Unidad 3: Repaso y Cierre', completed: false },
  ];
};

function enrichExamItem(raw: any): ExamItem {
  const diffDays = getArgentinaExamDiffDays(raw.date);
  const weight = Number(raw.weight ?? 1.0);
  return {
    id: String(raw.id),
    title: String(raw.type || raw.title || 'Examen'),
    date: String(raw.date),
    dateFormatted: formatCalendarDateEs(raw.date),
    daysRemaining: diffDays,
    countdownLabel: formatExamCountdownLabel(diffDays),
    weight,
    isCritical: diffDays >= 0 && diffDays <= 7,
  };
}

interface SyllabusContentProps {
  subject: AcademicSubject;
  onClose: () => void;
  onSubjectUpdated?: (updated: Partial<AcademicSubject>) => void;
}

export const SyllabusContent: React.FC<SyllabusContentProps> = ({
  subject,
  onClose,
  onSubjectUpdated,
}) => {
  const [topics, setTopics] = useState<Array<{ id: number; title: string; completed: boolean }>>(() => {
    if (subject.syllabus && Array.isArray(subject.syllabus) && subject.syllabus.length > 0) {
      return JSON.parse(JSON.stringify(subject.syllabus));
    }
    return getDefaultTopicsForSubject(subject.name);
  });
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const completedCount = topics.filter((t) => t.completed).length;
  const currentPerc = topics.length > 0 ? Math.round((completedCount / topics.length) * 100) : 0;

  const handleToggleTopic = (topicId: number) => {
    setTopics((prev) =>
      prev.map((t) => (t.id === topicId ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleAddTopic = (e?: React.FormEvent | React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!newTopicTitle.trim()) return;
    const nextId = topics.length > 0 ? Math.max(...topics.map((t) => t.id)) + 1 : 1;
    setTopics((prev) => [...prev, { id: nextId, title: newTopicTitle.trim(), completed: false }]);
    setNewTopicTitle('');
  };

  const handleRemoveTopic = (topicId: number, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setTopics((prev) => prev.filter((t) => t.id !== topicId));
  };

  const handleSave = async (e: React.MouseEvent | React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsSaving(true);
    setFeedback(null);

    if (onSubjectUpdated) {
      onSubjectUpdated({
        syllabus: topics,
        progressPerc: currentPerc,
        completedTopicsCount: completedCount,
        totalTopicsCount: topics.length,
      });
    }

    try {
      await api.saveAcademicSyllabus({
        subjectName: subject.name,
        syllabus: topics,
      });
      setFeedback(`✓ Temario guardado con éxito (${currentPerc}% completado)`);
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      console.error('Error al guardar temario:', err);
      setFeedback(`Error: ${err.message || 'Error de red'}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-zinc-400 bg-[#0d1117] p-3 rounded-xl border border-[#30363d]">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#e50914]" />
          <span>Progreso: <strong className="text-white">{currentPerc}%</strong></span>
        </div>
        <span className="font-mono text-zinc-400">
          {completedCount} de {topics.length} unidades completadas
        </span>
      </div>

      <div className="overflow-y-auto space-y-2 pr-1 max-h-[42vh]">
        {topics.length === 0 ? (
          <p className="text-xs text-zinc-500 italic py-6 text-center">
            No hay unidades registradas en el temario. Puedes agregar una abajo.
          </p>
        ) : (
          topics.map((topic) => (
            <div
              key={topic.id}
              className="flex items-center justify-between p-3 rounded-xl bg-[#0d1117] border border-[#30363d] hover:border-zinc-500 transition-colors gap-2"
            >
              <label className="flex items-center gap-3 min-w-0 pr-2 flex-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={topic.completed}
                  onChange={() => handleToggleTopic(topic.id)}
                  className="w-4 h-4 rounded border-[#30363d] text-[#e50914] focus:ring-[#e50914] bg-[#161b22] accent-[#e50914] cursor-pointer shrink-0"
                />
                <span
                  className={`text-xs sm:text-sm truncate ${
                    topic.completed ? 'text-zinc-400 line-through' : 'text-zinc-100 font-medium'
                  }`}
                >
                  {topic.title}
                </span>
              </label>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                    topic.completed
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
                >
                  {topic.completed ? 'Visto' : 'Pendiente'}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleRemoveTopic(topic.id, e)}
                  className="p-1 rounded text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                  title="Eliminar tema"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleAddTopic} className="pt-2 border-t border-[#30363d] flex gap-2">
        <input
          type="text"
          value={newTopicTitle}
          onChange={(e) => setNewTopicTitle(e.target.value)}
          placeholder="Nueva unidad o tema..."
          className="flex-1 bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#e50914]"
        />
        <button
          type="button"
          onClick={handleAddTopic}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#21262d] hover:bg-[#30363d] text-white border border-[#30363d] transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5 text-[#e50914]" />
          <span>+ Agregar Tema</span>
        </button>
      </form>

      {feedback && (
        <div className="p-2.5 rounded-xl bg-[#0d281e] border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <Check className="w-3.5 h-3.5 stroke-[3]" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="pt-3 border-t border-[#30363d] flex items-center justify-between">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
          className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
        >
          Cerrar
        </button>

        <button
          type="button"
          disabled={isSaving}
          onClick={handleSave}
          className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-[#e50914] hover:bg-[#b80710] text-white shadow-lg shadow-[#e50914]/20 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Guardando...</span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>Guardar Cambios</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};

interface EditCourseContentProps {
  subject: AcademicSubject;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const EditCourseContent: React.FC<EditCourseContentProps> = ({
  subject,
  onClose,
  onSaved,
}) => {
  const [subjectName, setSubjectName] = useState(subject.name);
  const [schedules, setSchedules] = useState<
    Array<{ id: string; day: string; startTime: string; endTime: string }>
  >(() =>
    subject.schedules && subject.schedules.length > 0
      ? subject.schedules.map((s) => {
          const parts = String(s.time || '08:00 - 12:00')
            .split('-')
            .map((p) => p.trim());
          return {
            id: s.id,
            day: s.day || 'Lunes',
            startTime: parts[0] || '08:00',
            endTime: parts[1] || '12:00',
          };
        })
      : []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddSchedule = () => {
    setSchedules((prev) => [
      ...prev,
      { id: `sch-${Date.now()}-${Math.random()}`, day: 'Lunes', startTime: '08:00', endTime: '12:00' },
    ]);
  };

  const handleRemoveSchedule = (id: string) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSave = async (e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = subjectName.trim();
    if (!trimmed) {
      setError('El nombre de la materia es obligatorio.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await api.updateAcademicSubject({
        originalName: subject.name,
        name: trimmed,
        schedules: schedules.map((s) => ({
          day: s.day,
          startTime: s.startTime,
          endTime: s.endTime,
        })),
      });
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-bold text-zinc-300">Nombre de la Materia *</label>
        <input
          type="text"
          required
          value={subjectName}
          onChange={(e) => setSubjectName(e.target.value)}
          className="w-full px-3.5 py-2 rounded-xl bg-[#0d1117] border border-[#30363d] text-white text-xs focus:outline-none focus:border-[#E50914]"
        />
      </div>

      <p className="text-xs text-zinc-400">
        Configura los días y horarios de cursado semanal de esta materia (persistente en DB).
      </p>

      <div className="space-y-3 max-h-[38vh] overflow-y-auto pr-1">
        {schedules.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#0d1117] border border-dashed border-[#30363d] text-xs text-zinc-500 text-center">
            Sin horarios de cursado cargados (solo mesa de examen).
          </div>
        ) : (
          schedules.map((sch, idx) => (
            <div
              key={sch.id}
              className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] space-y-3"
            >
              <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
                <span>Bloque {idx + 1}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleRemoveSchedule(sch.id);
                  }}
                  className="text-red-400 hover:text-red-300 text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Quitar
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-zinc-400 font-bold block mb-1">Día</label>
                  <select
                    value={sch.day}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchedules((prev) =>
                        prev.map((s) => (s.id === sch.id ? { ...s, day: val } : s))
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#161b22] border border-[#30363d] text-white text-xs"
                  >
                    {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-zinc-400 font-bold block mb-1">Inicio</label>
                  <input
                    type="time"
                    value={sch.startTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchedules((prev) =>
                        prev.map((s) => (s.id === sch.id ? { ...s, startTime: val } : s))
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#161b22] border border-[#30363d] text-white text-xs font-mono [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-zinc-400 font-bold block mb-1">Fin</label>
                  <input
                    type="time"
                    value={sch.endTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchedules((prev) =>
                        prev.map((s) => (s.id === sch.id ? { ...s, endTime: val } : s))
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#161b22] border border-[#30363d] text-white text-xs font-mono [color-scheme:dark]"
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <button
        type="button"
        onClick={handleAddSchedule}
        className="w-full py-2.5 rounded-xl border border-dashed border-[#30363d] hover:border-zinc-500 text-xs font-bold text-zinc-400 hover:text-white transition-all flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Agregar Bloque Horario
      </button>

      <div className="pt-3 border-t border-[#30363d] flex items-center justify-between">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
          className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
        >
          Cancelar
        </button>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-[#e50914] hover:bg-[#b80710] text-white shadow-lg shadow-[#e50914]/20 transition-all cursor-pointer disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
          <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
        </button>
      </div>
    </form>
  );
};

interface AddExamToSubjectContentProps {
  subject: AcademicSubject;
  examToEdit?: ExamItem | null;
  onClose: () => void;
  onExamAdded: () => Promise<void>;
}

const AddExamToSubjectContent: React.FC<AddExamToSubjectContentProps> = ({
  subject,
  examToEdit,
  onClose,
  onExamAdded,
}) => {
  const isEditing = Boolean(examToEdit?.id);
  const [examType, setExamType] = useState(examToEdit?.title || 'Final Regular');
  const [examDate, setExamDate] = useState(() =>
    examToEdit?.date
      ? extractCalendarDateStr(examToEdit.date)
      : addDaysToDateStr(getArgentinaTodayStr(), 14)
  );
  const [weight, setWeight] = useState(examToEdit?.weight ?? 2.0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const STANDARD_EXAM_TYPES = [
    'Final Regular',
    'Final Libre',
    '1.º Parcial',
    '2.º Parcial',
    '3.º Parcial',
    'Recuperatorio',
    'Examen Global',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examDate) {
      setError('Selecciona la fecha del examen.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      if (isEditing && examToEdit) {
        await api.updateExam(examToEdit.id, {
          subject: subject.name,
          type: examType,
          date: examDate,
          weight: Number(weight),
        });
      } else {
        await api.createExam({
          subject: subject.name,
          type: examType,
          date: examDate,
          weight: Number(weight),
        });
      }
      await onExamAdded();
      onClose();
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el examen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-300">Tipo de Examen</label>
          <select
            value={examType}
            onChange={(e) => setExamType(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#0d1117] border border-[#30363d] text-white text-xs focus:outline-none focus:border-[#E50914]"
          >
            {STANDARD_EXAM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            {!STANDARD_EXAM_TYPES.includes(examType) && (
              <option value={examType}>{examType}</option>
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-zinc-300">Fecha del Examen</label>
          <input
            type="date"
            required
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#0d1117] border border-[#30363d] text-white text-xs font-mono focus:outline-none focus:border-[#E50914] [color-scheme:dark]"
          />
        </div>
      </div>

      <div className="space-y-2 p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d]">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-zinc-300">Ponderación (1.0 - 2.0)</span>
          <span className="font-mono font-bold text-[#f85149]">{Number(weight).toFixed(1)}x</span>
        </div>
        <input
          type="range"
          min="1.0"
          max="2.0"
          step="0.1"
          value={weight}
          onChange={(e) => setWeight(parseFloat(e.target.value))}
          className="w-full accent-[#E50914] cursor-pointer"
        />
      </div>

      <div className="pt-3 border-t border-[#30363d] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : '+ Guardar Examen'}
        </button>
      </div>
    </form>
  );
};

interface AcademicoPageProps {
  onSync?: () => void;
  onOpenDailyPlanner?: () => void;
  onOpenWeeklyGenerator?: () => void;
  onOpenRecurringRules?: () => void;
  hideTopHeader?: boolean;
  externalNewSubjectModalOpen?: boolean;
  onCloseExternalNewSubjectModal?: () => void;
}

export const AcademicoPage: React.FC<AcademicoPageProps> = ({
  onOpenDailyPlanner,
  onOpenWeeklyGenerator,
  onOpenRecurringRules,
  hideTopHeader = false,
  externalNewSubjectModalOpen,
  onCloseExternalNewSubjectModal,
}) => {
  const [subjects, setSubjects] = useState<AcademicSubject[]>(() => {
    try {
      const storageKey = getScopedStorageKey('academic_custom_subjects_v2');
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Could not read subjects from localStorage', e);
    }
    return [];
  });

  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeModal, setActiveModal] = useState<{
    type: ModalType;
    subject: AcademicSubject;
    exam?: ExamItem;
  } | null>(null);
  const [confirmDeleteSubjectName, setConfirmDeleteSubjectName] = useState<string | null>(null);
  const [deletingSubjectName, setDeletingSubjectName] = useState<string | null>(null);
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(null);
  const [deletingExamId, setDeletingExamId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [isNewSubjectModalOpen, setIsNewSubjectModalOpen] = useState(false);

  // New Subject / Exam Form State (siempre basado en fecha real Argentina UTC-3)
  const [formName, setFormName] = useState('');
  const [includeSchedule, setIncludeSchedule] = useState(false);
  const [formScheduleDay, setFormScheduleDay] = useState('Lunes');
  const [formScheduleTime, setFormScheduleTime] = useState('08:00 - 12:00');
  const [formShift, setFormShift] = useState<'Mañana' | 'Tarde' | 'Noche'>('Mañana');
  const [formExamType, setFormExamType] = useState('Final Regular');
  const [formExamDate, setFormExamDate] = useState(() =>
    addDaysToDateStr(getArgentinaTodayStr(), 14)
  );
  const [formWeight, setFormWeight] = useState(1.5);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  const saveSubjects = (newSubjects: AcademicSubject[]) => {
    setSubjects(newSubjects);
    try {
      const storageKey = getScopedStorageKey('academic_custom_subjects_v2');
      localStorage.setItem(storageKey, JSON.stringify(newSubjects));
    } catch (e) {
      console.error('Error saving to localStorage', e);
    }
  };

  const handleSubjectUpdated = (updatedData: Partial<AcademicSubject>) => {
    if (!activeModal) return;
    const targetName = activeModal.subject.name;
    setSubjects((prev) => {
      const next = prev.map((s) => {
        const match =
          s.name.toLowerCase() === targetName.toLowerCase() ||
          s.name.toLowerCase().includes(targetName.toLowerCase()) ||
          targetName.toLowerCase().includes(s.name.toLowerCase());
        if (match) {
          return { ...s, ...updatedData };
        }
        return s;
      });
      saveSubjects(next);
      return next;
    });

    setActiveModal((prev) =>
      prev ? { ...prev, subject: { ...prev.subject, ...updatedData } } : null
    );
  };

  // Recalcular días restantes dinámicamente en cada renderizado con fecha real Argentina (UTC-3)
  const visibleSubjects = useMemo(() => {
    return subjects
      .map((s) => ({
        ...s,
        exams: (s.exams || []).map((ex) => enrichExamItem(ex)),
      }))
      .filter((s) => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          (s.code && s.code.toLowerCase().includes(q))
        );
      });
  }, [subjects, searchTerm]);

  // Hidratar directamente desde PostgreSQL (/api/academic/subjects + /api/exams)
  const handleSyncData = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setIsLoading(true);
    try {
      const [serverSubjects, serverExams] = await Promise.all([
        api.getAcademicSubjects().catch(() => null),
        api.getExams().catch(() => null),
      ]);

      const dbSubjects = Array.isArray(serverSubjects) ? serverSubjects : [];
      const dbExams = Array.isArray(serverExams) ? serverExams : [];

      setSubjects((prev) => {
        const merged: AcademicSubject[] = [];
        const seenNames = new Set<string>();

        const normalizeName = (s: string) =>
          s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

        // 1. Hidratar materias provenientes de la base de datos
        for (const srv of dbSubjects) {
          const norm = normalizeName(srv.name);
          seenNames.add(norm);

          const existingLocal = prev.find((p) => normalizeName(p.name) === norm);
          const syllabusTopics: Array<{ id: number; title: string; completed: boolean }> =
            Array.isArray(srv.syllabus) ? srv.syllabus : existingLocal?.syllabus || [];
          const completedCount = syllabusTopics.filter((t) => t.completed).length;

          const srvExams: ExamItem[] = Array.isArray(srv.exams)
            ? srv.exams.map((ex: any) => enrichExamItem(ex))
            : [];

          const srvSchedules: ClassSchedule[] =
            Array.isArray(srv.schedules) && srv.schedules.length > 0
              ? srv.schedules
              : existingLocal?.schedules || [];

          const hasOnlyFinals = srvExams.length > 0 && srvExams.every((ex) => /final/i.test(ex.title));

          merged.push({
            id: String(srv.id || existingLocal?.id || `subj-${norm}`),
            name: String(srv.name),
            code: existingLocal?.code || srv.name.substring(0, 3).toUpperCase(),
            statusBadge: hasOnlyFinals && srvSchedules.length === 0 ? 'Mesa de Final' : 'En Cursada',
            progressPerc: typeof srv.progressPerc === 'number' ? srv.progressPerc : existingLocal?.progressPerc ?? 0,
            completedTopicsCount: syllabusTopics.length > 0 ? completedCount : existingLocal?.completedTopicsCount ?? 0,
            totalTopicsCount: syllabusTopics.length > 0 ? syllabusTopics.length : existingLocal?.totalTopicsCount ?? 0,
            schedules: srvSchedules,
            exams: srvExams,
            units: existingLocal?.units || [],
            syllabus: syllabusTopics,
            priorityWeight: srvExams[0]?.weight || existingLocal?.priorityWeight || 1.5,
            color: '#E50914',
          });
        }

        // 2. Garantizar que todo Exam persistente en DB tenga su tarjeta visible aunque falten meses
        for (const ex of dbExams) {
          const norm = normalizeName(ex.subject || '');
          if (!norm) continue;
          if (!seenNames.has(norm)) {
            seenNames.add(norm);
            const enriched = enrichExamItem(ex);
            merged.push({
              id: `subj-${norm}`,
              name: ex.subject,
              code: ex.subject.substring(0, 3).toUpperCase(),
              statusBadge: /final/i.test(enriched.title) ? 'Mesa de Final' : 'En Cursada',
              progressPerc: 0,
              completedTopicsCount: 0,
              totalTopicsCount: 0,
              schedules: [],
              exams: [enriched],
              units: [],
              syllabus: [],
              priorityWeight: enriched.weight,
              color: '#E50914',
            });
          }
        }

        saveSubjects(merged);
        return merged;
      });
    } catch (err) {
      console.warn('API sync fallback to cached state', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    handleSyncData();
  }, []);

  useEffect(() => {
    const handleWindowFocus = () => {
      if (activeModal) return;
    };
    window.addEventListener('focus', handleWindowFocus);
    return () => window.removeEventListener('focus', handleWindowFocus);
  }, [activeModal]);

  const handleDeleteExam = async (examId: string) => {
    try {
      setDeletingExamId(examId);
      await api.deleteExam(examId);
      setConfirmDeleteExamId(null);
      await handleSyncData();
    } catch (err) {
      console.error('Error eliminando examen:', err);
    } finally {
      setDeletingExamId(null);
    }
  };

  const handleDeleteSubject = async (subjectName: string) => {
    try {
      setDeletingSubjectName(subjectName);
      await api.deleteAcademicSubject(subjectName);
      setConfirmDeleteSubjectName(null);
      await handleSyncData();
    } catch (err) {
      console.error('Error eliminando materia:', err);
    } finally {
      setDeletingSubjectName(null);
    }
  };

  // Submit "+ Nueva Materia / Final"
  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!formName.trim()) {
      setFormFeedback('Por favor ingresa el nombre de la materia.');
      return;
    }

    setFormSubmitting(true);
    setFormFeedback(null);

    try {
      await fetchApi('/academic/subject', {
        method: 'POST',
        body: JSON.stringify({
          name: formName.trim(),
          scheduleDay: includeSchedule ? formScheduleDay : undefined,
          scheduleTime: includeSchedule ? formScheduleTime : undefined,
          examType: formExamType,
          examDate: formExamDate,
          weight: Number(formWeight),
          progressPerc: 0,
        }),
      });

      await handleSyncData();
      setIsNewSubjectModalOpen(false);
      if (onCloseExternalNewSubjectModal) onCloseExternalNewSubjectModal();

      setFormName('');
      setIncludeSchedule(false);
      setFormScheduleDay('Lunes');
      setFormScheduleTime('08:00 - 12:00');
      setFormShift('Mañana');
      setFormExamType('Final Regular');
      setFormExamDate(addDaysToDateStr(getArgentinaTodayStr(), 14));
      setFormWeight(1.5);
    } catch (err: any) {
      console.error('Error al crear materia / examen:', err);
      setFormFeedback(err.message || 'No se pudo guardar en el servidor.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const currentYear = getArgentinaTodayStr().slice(0, 4);

  return (
    <div className="w-full bg-[#09090B] text-white min-h-screen pb-24">
      {!hideTopHeader && (
        <header className="h-16 border-b border-[#30363d] bg-[#0d1117] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#E50914] flex items-center justify-center font-black text-white text-sm shadow-[0_0_12px_rgba(229,9,20,0.4)] shrink-0">
                <GraduationCap className="w-4 h-4 text-white" />
              </div>
              <span className="text-xs font-bold text-zinc-400 tracking-wider uppercase hidden md:inline">
                LifeFlow
              </span>
              <span className="text-zinc-600 hidden md:inline">/</span>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                Plan Académico & Materias
              </h2>
            </div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#161b22] text-[#f0f6fc] border border-[#30363d] shadow-sm shrink-0">
              Ciclo {currentYear}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleSyncData}
              disabled={isLoading}
              title="Sincronizar datos"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161b22] text-[#c9d1d9] border border-[#30363d] hover:border-zinc-400 hover:text-white transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-zinc-400 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sincronizar</span>
            </button>

            {onOpenDailyPlanner && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenDailyPlanner();
                }}
                className="hidden md:flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#161b22] text-[#c9d1d9] border border-[#30363d] hover:border-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                <span>Planificar mi día</span>
              </button>
            )}

            {onOpenRecurringRules && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenRecurringRules();
                }}
                className="hidden lg:flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#161b22] text-[#c9d1d9] border border-[#30363d] hover:border-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                <span>Horarios Fijos</span>
              </button>
            )}

            {onOpenWeeklyGenerator && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenWeeklyGenerator();
                }}
                className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#161b22] text-[#c9d1d9] border border-[#30363d] hover:border-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-zinc-400" />
                <span>Generar semana</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsNewSubjectModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white border border-[#E50914] shadow-[0_0_12px_rgba(229,9,20,0.35)] transition-all active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>+ Nueva Materia / Final</span>
            </button>
          </div>
        </header>
      )}

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Banner Hero / Context */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#161b22] border border-[#30363d]">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#E50914] animate-ping" />
              <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">
                Planificación Académica Activa
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Parciales y finales persistentes por cuenta con cuenta regresiva real en hora Argentina (UTC-3).
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:flex-none">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrar materia..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0d1117] border border-[#30363d] rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-[#E50914] transition-colors"
              />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsNewSubjectModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#c40811] text-white flex items-center gap-1.5 transition-all shadow-sm cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir</span>
            </button>
          </div>
        </div>

        {/* Tarjetas de Materias Activas */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#E50914]" />
              <h3 className="text-sm font-extrabold text-white tracking-wide uppercase">
                Materias y Exámenes ({visibleSubjects.length})
              </h3>
            </div>
            <span className="text-[11px] text-zinc-400 font-mono">
              Ciclo Lectivo {currentYear} · UTC-3
            </span>
          </div>

          {visibleSubjects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visibleSubjects.map((subj) => (
                <div
                  key={subj.id}
                  className="rounded-2xl bg-[#161b22] border border-[#30363d] p-5 sm:p-6 space-y-5 hover:border-zinc-500 transition-all duration-200 shadow-lg relative overflow-hidden group"
                >
                  <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#E50914] via-[#f85149] to-[#E50914]/40" />

                  {/* Header de la Tarjeta */}
                  <div className="flex items-start justify-between gap-2.5 pt-1 flex-wrap">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-base sm:text-lg font-black text-white tracking-tight break-words">
                          {subj.name}
                        </h4>
                        {subj.code && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[#0d1117] text-zinc-400 border border-[#30363d]">
                            {subj.code}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Ponderación académica: <span className="font-semibold text-zinc-300">{subj.priorityWeight.toFixed(1)}x</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#0d281e] text-[#34d399] border border-[#10b981]/30 shadow-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse" />
                        {subj.statusBadge}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveModal({ type: 'EDIT_COURSE', subject: subj })}
                        title="Editar materia y horarios"
                        aria-label={`Editar ${subj.name}`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteSubjectName(
                            confirmDeleteSubjectName === subj.name ? null : subj.name
                          )
                        }
                        title="Eliminar materia"
                        aria-label={`Eliminar ${subj.name}`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {confirmDeleteSubjectName === subj.name && (
                    <div className="p-3 rounded-xl bg-red-950/30 border border-red-800/50 space-y-2 text-xs">
                      <p className="text-red-200 font-semibold">
                        ¿Eliminar "{subj.name}" junto con sus exámenes y cursados?
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSubjectName(null)}
                          className="px-3 py-1 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubject(subj.name)}
                          disabled={deletingSubjectName === subj.name}
                          className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          {deletingSubjectName === subj.name ? 'Eliminando...' : 'Confirmar'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Progreso de Estudio */}
                  <div className="space-y-2 p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d]/80">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-300 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#E50914]" />
                        Progreso de Estudio
                      </span>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-zinc-400 text-[11px]">
                          ({subj.completedTopicsCount} / {subj.totalTopicsCount} temas vistos)
                        </span>
                        <span className="text-sm font-black text-white">
                          {subj.progressPerc}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-2.5 bg-[#161b22] border border-[#30363d] rounded-full overflow-hidden p-[1px]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#E50914] to-[#f85149] transition-all duration-500 shadow-[0_0_8px_rgba(229,9,20,0.5)]"
                        style={{ width: `${Math.min(100, Math.max(0, subj.progressPerc))}%` }}
                      />
                    </div>
                  </div>

                  {/* Horarios de Cursado (si existen) */}
                  {subj.schedules && subj.schedules.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        Horarios de Cursado
                      </h5>

                      <div className="space-y-1.5">
                        {subj.schedules.map((sch) => (
                          <div
                            key={sch.id}
                            className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#0d1117] border border-[#30363d] text-xs font-mono"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white">{sch.day}:</span>
                              <span className="text-zinc-300">{sch.time}</span>
                            </div>
                            <span className="text-[10px] font-sans font-semibold px-2 py-0.5 rounded-md bg-[#161b22] text-zinc-400 border border-[#30363d]">
                              {sch.shift}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Próximos Exámenes */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h5 className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                        Parciales y Finales
                      </h5>
                      <button
                        type="button"
                        onClick={() => setActiveModal({ type: 'ADD_EXAM', subject: subj })}
                        className="text-[11px] font-bold text-[#ff7b72] hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Agregar fecha</span>
                      </button>
                    </div>

                    {subj.exams.length > 0 ? (
                      <div className="space-y-2">
                        {subj.exams.map((exam) => {
                          const isFinished = exam.daysRemaining < 0;
                          const isRed = !isFinished && (exam.daysRemaining <= 2 || exam.isCritical);

                          return (
                            <div
                              key={exam.id}
                              className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                                isFinished
                                  ? 'bg-[#0d1117]/70 border-[#30363d]/60 opacity-75'
                                  : isRed
                                  ? 'bg-[#220d0f] border-[#E50914]/50 shadow-[0_0_14px_rgba(229,9,20,0.15)]'
                                  : 'bg-[#1e1708] border-[#d29922]/40'
                              }`}
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-white">
                                    {exam.title}:
                                  </span>
                                  <span className="text-xs text-zinc-300 capitalize">
                                    {exam.dateFormatted}
                                  </span>
                                </div>
                                <p className="text-[10px] text-zinc-400">
                                  Ponderación: {exam.weight.toFixed(1)}x • Persistente en DB
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto flex-wrap">
                                {isFinished ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono bg-zinc-800/80 text-zinc-400 border border-zinc-700">
                                    <Check className="w-3 h-3 text-zinc-400" />
                                    <span>{exam.countdownLabel}</span>
                                  </span>
                                ) : isRed ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono bg-[#E50914]/20 text-[#ff7b72] border border-[#E50914]/60 shadow-[0_0_10px_rgba(229,9,20,0.3)]">
                                    <AlertCircle className="w-3.5 h-3.5 text-[#ff7b72]" />
                                    <span>{exam.countdownLabel}</span>
                                    <span className="text-[9px] uppercase px-1 rounded bg-[#E50914] text-white font-sans font-black">
                                      Crítico
                                    </span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono bg-[#d29922]/15 text-[#e3b341] border border-[#d29922]/50">
                                    <Clock className="w-3.5 h-3.5 text-[#e3b341]" />
                                    <span>{exam.countdownLabel}</span>
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveModal({ type: 'EDIT_EXAM', subject: subj, exam })
                                  }
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#21262d] transition-colors cursor-pointer"
                                  title="Editar examen"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>

                                {confirmDeleteExamId === exam.id ? (
                                  <div className="inline-flex items-center gap-1 bg-red-950/50 border border-red-800/60 rounded-lg px-2 py-0.5 text-[10px]">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExam(exam.id)}
                                      disabled={deletingExamId === exam.id}
                                      className="text-red-300 hover:text-white font-bold cursor-pointer"
                                    >
                                      {deletingExamId === exam.id ? '...' : 'Borrar'}
                                    </button>
                                    <span className="text-zinc-600">/</span>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteExamId(null)}
                                      className="text-zinc-400 hover:text-white cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteExamId(exam.id)}
                                    className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                                    title="Eliminar fecha de examen"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-[#0d1117] border border-dashed border-[#30363d] text-[11px] text-zinc-500 text-center">
                        Sin fechas de examen cargadas. Usa "+ Agregar fecha" para registrar un parcial o final.
                      </div>
                    )}
                  </div>

                  {/* Acciones */}
                  <div className="pt-2 border-t border-[#30363d] flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActiveModal({ type: 'SYLLABUS', subject: subj });
                      }}
                      className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] hover:text-white border border-[#30363d] transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#E50914]" />
                      <span>Ver Temario / Unidades</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActiveModal({ type: 'EDIT_COURSE', subject: subj });
                      }}
                      className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-[#161b22] hover:bg-[#21262d] text-zinc-300 hover:text-white border border-[#30363d] hover:border-zinc-500 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                      <span>Editar Materia</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-12 rounded-2xl bg-[#161b22] border border-dashed border-[#30363d] text-center space-y-3">
              <GraduationCap className="w-8 h-8 text-zinc-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-zinc-300">No tienes materias o finales registrados</p>
                <p className="text-xs text-zinc-500">Agrega materias o fechas de finales; se guardan permanentemente en tu cuenta hasta su fecha.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewSubjectModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E50914] hover:bg-[#c40811] text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Añadir materia / final</span>
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Modal Portal: Temario / Cursado / Agregar o Editar Examen */}
      {mounted && typeof document !== 'undefined' && activeModal && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#161b22] border border-[#30363d] rounded-2xl p-5 sm:p-6 text-white shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4 border-b border-[#30363d] pb-3 gap-2">
              <h3 className="text-base sm:text-lg font-bold truncate">
                {activeModal.type === 'SYLLABUS'
                  ? `Temario: ${activeModal.subject.name}`
                  : activeModal.type === 'ADD_EXAM'
                  ? `Nuevo Examen / Final: ${activeModal.subject.name}`
                  : activeModal.type === 'EDIT_EXAM'
                  ? `Editar Examen: ${activeModal.subject.name}`
                  : `Editar Materia: ${activeModal.subject.name}`}
              </h3>
              <button
                type="button"
                className="text-gray-400 hover:text-white text-xl p-1 cursor-pointer transition-colors shrink-0"
                onClick={() => setActiveModal(null)}
              >
                ✕
              </button>
            </div>

            {activeModal.type === 'SYLLABUS' && (
              <SyllabusContent
                subject={activeModal.subject}
                onClose={() => setActiveModal(null)}
                onSubjectUpdated={handleSubjectUpdated}
              />
            )}

            {activeModal.type === 'EDIT_COURSE' && (
              <EditCourseContent
                subject={activeModal.subject}
                onClose={() => setActiveModal(null)}
                onSaved={handleSyncData}
              />
            )}

            {activeModal.type === 'ADD_EXAM' && (
              <AddExamToSubjectContent
                subject={activeModal.subject}
                onClose={() => setActiveModal(null)}
                onExamAdded={handleSyncData}
              />
            )}

            {activeModal.type === 'EDIT_EXAM' && (
              <AddExamToSubjectContent
                subject={activeModal.subject}
                examToEdit={activeModal.exam}
                onClose={() => setActiveModal(null)}
                onExamAdded={handleSyncData}
              />
            )}
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: + NUEVA MATERIA / FINAL */}
      {(isNewSubjectModalOpen || externalNewSubjectModalOpen) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => {
            setIsNewSubjectModalOpen(false);
            if (onCloseExternalNewSubjectModal) onCloseExternalNewSubjectModal();
          }}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#161b22] border border-[#30363d] shadow-2xl p-5 sm:p-6 space-y-6 text-white relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-[#E50914] flex items-center justify-center">
                    <Plus className="w-3.5 h-3.5 text-white" />
                  </div>
                  Nueva Materia / Final
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Registra una cursada académica o fecha de examen final persistente en tu cuenta.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsNewSubjectModalOpen(false);
                  if (onCloseExternalNewSubjectModal) onCloseExternalNewSubjectModal();
                }}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#30363d] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formFeedback && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-300">
                {formFeedback}
              </div>
            )}

            <form onSubmit={handleCreateSubject} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-300">Nombre de la Materia *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: AM2, Sistemas Operativos, Base de Datos..."
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1117] border border-[#30363d] text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-[#E50914] transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-300">Tipo de Examen</label>
                  <select
                    value={formExamType}
                    onChange={(e) => setFormExamType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0d1117] border border-[#30363d] text-white text-xs focus:outline-none focus:border-[#E50914]"
                  >
                    <option value="Final Regular">Final Regular</option>
                    <option value="Final Libre">Final Libre</option>
                    <option value="1.º Parcial">1.º Parcial</option>
                    <option value="2.º Parcial">2.º Parcial</option>
                    <option value="3.º Parcial">3.º Parcial</option>
                    <option value="Examen Global">Examen Global</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-300">Fecha del Examen</label>
                  <input
                    type="date"
                    required
                    value={formExamDate}
                    onChange={(e) => setFormExamDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0d1117] border border-[#30363d] text-white text-xs font-mono focus:outline-none focus:border-[#E50914] [color-scheme:dark]"
                  />
                </div>
              </div>

              {/* Checkbox opcional de cursado semanal */}
              <div className="space-y-3 p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d]">
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSchedule}
                    onChange={(e) => setIncludeSchedule(e.target.checked)}
                    className="rounded border-zinc-600 accent-[#E50914] w-4 h-4 cursor-pointer"
                  />
                  <span>También estoy cursando esta materia (agregar horario semanal)</span>
                </label>

                {includeSchedule && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-zinc-400">Día de Cursado</label>
                      <select
                        value={formScheduleDay}
                        onChange={(e) => setFormScheduleDay(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#161b22] border border-[#30363d] text-white text-xs focus:outline-none focus:border-[#E50914]"
                      >
                        <option value="Lunes">Lunes</option>
                        <option value="Martes">Martes</option>
                        <option value="Miércoles">Miércoles</option>
                        <option value="Jueves">Jueves</option>
                        <option value="Viernes">Viernes</option>
                        <option value="Sábado">Sábado</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-zinc-400">Horario</label>
                      <input
                        type="text"
                        value={formScheduleTime}
                        onChange={(e) => setFormScheduleTime(e.target.value)}
                        placeholder="08:00 - 12:00"
                        className="w-full px-3 py-2 rounded-xl bg-[#161b22] border border-[#30363d] text-white text-xs font-mono focus:outline-none focus:border-[#E50914]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-zinc-400">Turno</label>
                      <select
                        value={formShift}
                        onChange={(e) => setFormShift(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-[#161b22] border border-[#30363d] text-white text-xs focus:outline-none focus:border-[#E50914]"
                      >
                        <option value="Mañana">Mañana</option>
                        <option value="Tarde">Tarde</option>
                        <option value="Noche">Noche</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2 p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-zinc-300">
                    Ponderación de Prioridad (1.0 - 2.0)
                  </span>
                  <span className="font-mono font-bold text-[#f85149] px-2 py-0.5 rounded bg-[#161b22] border border-[#30363d]">
                    {Number(formWeight).toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="1.0"
                  max="2.0"
                  step="0.1"
                  value={formWeight}
                  onChange={(e) => setFormWeight(parseFloat(e.target.value))}
                  className="w-full accent-[#E50914] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
                  <span>1.0x (Normal)</span>
                  <span>1.5x (Recomendada)</span>
                  <span>2.0x (Crítica Máxima)</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewSubjectModalOpen(false);
                    if (onCloseExternalNewSubjectModal) onCloseExternalNewSubjectModal();
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#21262d] hover:bg-[#30363d] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white transition-all shadow-[0_0_12px_rgba(229,9,20,0.4)] flex items-center gap-2 cursor-pointer"
                >
                  {formSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Guardar Materia / Final</span>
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

export default AcademicoPage;
