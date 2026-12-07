import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Plus,
  Trash2,
  Edit3,
  Copy,
  Briefcase,
  GraduationCap,
  Dumbbell,
  BookOpen,
  FolderKanban,
  Sparkles,
  X,
  RotateCcw,
  Smile,
  TrendingUp,
  Sun,
  Sunset,
  Moon,
  GraduationCap as CapIcon,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getISOWeek, getISOWeekYear } from 'date-fns';
import {
  getArgentinaParts,
  getArgentinaWeekMondayStr,
  addDaysToDateStr,
  getArgentinaExamDiffDays,
  formatExamCountdownLabel,
  extractCalendarDateStr,
} from '../../utils/argentinaDate';

export interface GuidedBlock {
  id: string;
  dayOfWeek: number; // 0..6 (1=Lun, 2=Mar, 3=Mié, 4=Jue, 5=Vie, 6=Sáb, 0=Dom)
  startTime: string; // "HH:mm"
  endTime: string;   // "HH:mm"
  title: string;
  category: 'WORK' | 'ACADEMIC' | 'FITNESS' | 'READING' | 'PROJECTS' | 'TRADING' | 'PERSONAL';
  isRecurring: boolean;
  syncToModule: boolean;
}

export interface GuidedDayByDayPlannerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  onPlanApplied?: (updatedUser?: any) => void;
  initialStartDate?: string;
  ritualMode?: boolean;
}

const DAYS = [
  { id: 1, name: 'Lunes', short: 'Lun' },
  { id: 2, name: 'Martes', short: 'Mar' },
  { id: 3, name: 'Miércoles', short: 'Mié' },
  { id: 4, name: 'Jueves', short: 'Jue' },
  { id: 5, name: 'Viernes', short: 'Vie' },
  { id: 6, name: 'Sábado', short: 'Sáb' },
  { id: 0, name: 'Domingo', short: 'Dom' },
];

const CATEGORIES: Array<{
  key: GuidedBlock['category'];
  label: string;
  sub: string;
  icon: React.ElementType;
  badge: string;
  border: string;
}> = [
  { key: 'WORK', label: 'Trabajo', sub: 'Oficina / Empleo', icon: Briefcase, badge: 'bg-sky-950/60 text-sky-300 border-sky-800', border: 'border-l-sky-500' },
  { key: 'ACADEMIC', label: 'Estudio', sub: 'Cursada / Materias', icon: GraduationCap, badge: 'bg-purple-950/60 text-purple-300 border-purple-800', border: 'border-l-purple-500' },
  { key: 'TRADING', label: 'Trading', sub: 'NYSE / Inversiones', icon: TrendingUp, badge: 'bg-teal-950/60 text-teal-300 border-teal-800', border: 'border-l-teal-500' },
  { key: 'FITNESS', label: 'Gimnasio', sub: 'Deporte / Salud', icon: Dumbbell, badge: 'bg-emerald-950/60 text-emerald-300 border-emerald-800', border: 'border-l-emerald-500' },
  { key: 'READING', label: 'Lectura', sub: 'Libros / Hábito', icon: BookOpen, badge: 'bg-amber-950/60 text-amber-300 border-amber-800', border: 'border-l-amber-500' },
  { key: 'PROJECTS', label: 'Proyecto', sub: 'Deep Work propio', icon: FolderKanban, badge: 'bg-cyan-950/60 text-cyan-300 border-cyan-800', border: 'border-l-cyan-500' },
  { key: 'PERSONAL', label: 'Personal', sub: 'Descanso / Familia', icon: Smile, badge: 'bg-zinc-800 text-zinc-300 border-zinc-700', border: 'border-l-zinc-500' },
];

export const GuidedDayByDayPlanner: React.FC<GuidedDayByDayPlannerProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onPlanApplied,
  initialStartDate,
  ritualMode = false,
}) => {
  const { user, updateUser } = useAuth();

  const dismissModalForWeek = () => {
    if (user?.id) {
      const week = getISOWeek(new Date());
      const year = getISOWeekYear(new Date());
      const isoWeekKey = `${year}-W${String(week).padStart(2, '0')}`;
      try {
        localStorage.setItem(`lifeflow_${user.id}_week_prompt_dismissed_${isoWeekKey}`, 'true');
      } catch (e) {
        console.warn('Could not save dismissal to localStorage', e);
      }
    }
  };

  const handleClose = () => {
    dismissModalForWeek();
    onClose();
  };

  const [currentDayIndex, setCurrentDayIndex] = useState<number>(0); // 0 = Lunes, 6 = Domingo
  const [blocksByDay, setBlocksByDay] = useState<Record<number, GuidedBlock[]>>({
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    0: [],
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<any | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Estados para Copia de Día Completo y Copia Individual de Bloques
  const [showCopyDayMenu, setShowCopyDayMenu] = useState(false);
  const [selectedCopyTargetDays, setSelectedCopyTargetDays] = useState<number[]>([]);
  const [replaceTargetDays, setReplaceTargetDays] = useState(false);
  const [copyingDay, setCopyingDay] = useState(false);
  const [openBlockCopyMenuId, setOpenBlockCopyMenuId] = useState<string | null>(null);
  const [showOtherDaysSelectorForBlockId, setShowOtherDaysSelectorForBlockId] = useState<string | null>(null);

  // Formulario de nueva actividad inline
  const [newStartTime, setNewStartTime] = useState('08:00');
  const [newEndTime, setNewEndTime] = useState('09:00');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<GuidedBlock['category']>('WORK');
  const [newIsRecurring, setNewIsRecurring] = useState(true);
  const [newSyncToModule, setNewSyncToModule] = useState(true);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);

  // Fecha del lunes de la semana (America/Argentina/Mendoza)
  const currentWeekMondayStr = useMemo(() => getArgentinaWeekMondayStr(new Date(), false), []);
  const nextWeekMondayStr = useMemo(() => {
    const parts = getArgentinaParts(new Date());
    if (parts.dayOfWeek === 0) return addDaysToDateStr(parts.dateStr, 1);
    return addDaysToDateStr(getArgentinaWeekMondayStr(new Date(), false), 7);
  }, []);

  const [startDate, setStartDate] = useState(() =>
    initialStartDate || getArgentinaWeekMondayStr(new Date(), Boolean(ritualMode))
  );
  const [upcomingExams, setUpcomingExams] = useState<any[]>([]);
  const [savedFixedRoutines, setSavedFixedRoutines] = useState<any[]>([]);
  const [sundayRitualStatus, setSundayRitualStatus] = useState<any | null>(null);

  const currentDay = DAYS[currentDayIndex];

  // Cargar rutinas fijas, finales persistentes y estado del Ritual Dominical al abrir el modal
  useEffect(() => {
    if (isOpen) {
      const targetMonday =
        initialStartDate || getArgentinaWeekMondayStr(new Date(), Boolean(ritualMode));
      setStartDate(targetMonday);
      setError(null);
      setSuccessInfo(null);
      setCopyFeedback(null);
      setCurrentDayIndex(0);
      loadExistingRoutines(targetMonday);
    }
  }, [isOpen, initialStartDate, ritualMode]);

  const mapRawCategoryToGuided = (rawCat?: string): GuidedBlock['category'] => {
    const upperCat = (rawCat || '').toUpperCase();
    if (upperCat.includes('WORK') || upperCat.includes('TRABAJ')) return 'WORK';
    if (upperCat.includes('ACADEM') || upperCat.includes('ESTUD') || upperCat.includes('STUDY')) return 'ACADEMIC';
    if (upperCat.includes('TRAD') || upperCat.includes('INVER') || upperCat.includes('MERCAD')) return 'TRADING';
    if (upperCat.includes('FIT') || upperCat.includes('GYM') || upperCat.includes('DEPORT')) return 'FITNESS';
    if (upperCat.includes('READ') || upperCat.includes('LECT')) return 'READING';
    if (upperCat.includes('PROJ')) return 'PROJECTS';
    return 'PERSONAL';
  };

  const loadExistingRoutines = async (targetStartDate?: string) => {
    try {
      setLoading(true);
      const effectiveStart = targetStartDate || startDate;
      const [routinesRes, preCheckRes, examsRes] = await Promise.allSettled([
        api.getRoutines(),
        api.getPlannerPreCheck(effectiveStart),
        api.getExams(),
      ]);

      const rawRoutines =
        routinesRes.status === 'fulfilled' && Array.isArray(routinesRes.value)
          ? routinesRes.value
          : [];
      const preCheck = preCheckRes.status === 'fulfilled' ? preCheckRes.value : null;
      const rawExamsList =
        examsRes.status === 'fulfilled' && Array.isArray(examsRes.value)
          ? examsRes.value
          : [];

      const fixedFromPreCheck = Array.isArray(preCheck?.fixedRoutines) ? preCheck.fixedRoutines : [];
      const mergedRoutines = rawRoutines.length > 0 ? rawRoutines : fixedFromPreCheck;
      setSavedFixedRoutines(mergedRoutines);
      setSundayRitualStatus(preCheck?.sundayRitual || null);

      if (preCheck?.sundayRitual?.shouldShowBanner && !initialStartDate) {
        setStartDate(preCheck.sundayRitual.nextMondayStr || nextWeekMondayStr);
      }

      // Combinar finales persistentes de pre-check + GET /exams
      const rawUpcoming = Array.isArray(preCheck?.upcomingExams) && preCheck.upcomingExams.length > 0
        ? preCheck.upcomingExams
        : rawExamsList;

      const normalizedExams = rawUpcoming
        .map((ex: any) => {
          const diffDays =
            typeof ex.daysRemaining === 'number'
              ? ex.daysRemaining
              : getArgentinaExamDiffDays(ex.date);
          const subjectLabel =
            (typeof ex.subject === 'string' && ex.subject.trim()) ||
            ex.subjectName ||
            ex.subject?.name ||
            ex.title ||
            'Materia';
          return {
            ...ex,
            subjectLabel,
            examTypeLabel: ex.type || ex.title || 'Evaluación',
            dateStr: ex.dateStr || extractCalendarDateStr(ex.date),
            diffDays,
            countdownLabel: formatExamCountdownLabel(diffDays),
          };
        })
        .filter((ex: any) => ex.diffDays >= 0)
        .sort((a: any, b: any) => a.diffDays - b.diffDays);

      setUpcomingExams(normalizedExams);

      const initialBlocks: Record<number, GuidedBlock[]> = {
        1: [],
        2: [],
        3: [],
        4: [],
        5: [],
        6: [],
        0: [],
      };

      const seenKeys = new Set<string>();

      for (const r of mergedRoutines) {
        const d = typeof r.dayOfWeek === 'number' ? r.dayOfWeek : 1;
        const sTime = r.startTime || '08:00';
        const eTime = r.endTime || '09:00';
        const title = r.title || 'Actividad';
        const key = `${d}-${sTime}-${title.toLowerCase()}`;

        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const cat = mapRawCategoryToGuided(r.category);

        if (initialBlocks[d]) {
          initialBlocks[d].push({
            id: r.id || `r-${Date.now()}-${Math.random()}`,
            dayOfWeek: d,
            startTime: sTime,
            endTime: eTime,
            title,
            category: cat,
            isRecurring: true,
            syncToModule: true,
          });
        }
      }

      // Ordenar bloques cronológicamente
      Object.keys(initialBlocks).forEach((k) => {
        const num = Number(k);
        initialBlocks[num].sort((a, b) => a.startTime.localeCompare(b.startTime));
      });

      setBlocksByDay(initialBlocks);
    } catch (e: any) {
      console.warn('Error loading routines for guided planner:', e);
    } finally {
      setLoading(false);
    }
  };

  const showTempFeedback = (msg: string) => {
    setCopyFeedback(msg);
    setTimeout(() => setCopyFeedback(null), 3500);
  };

  const addQuickBlockToDays = (
    targetDayIds: number[],
    spec: {
      startTime: string;
      endTime: string;
      title: string;
      category: GuidedBlock['category'];
      isRecurring: boolean;
      syncToModule: boolean;
    }
  ): number => {
    let addedCount = 0;
    setBlocksByDay((prev) => {
      const next = { ...prev };
      for (const dayId of targetDayIds) {
        const existing = next[dayId] || [];
        const dup = existing.some(
          (b) =>
            b.startTime === spec.startTime &&
            b.title.trim().toLowerCase() === spec.title.trim().toLowerCase()
        );
        if (dup) continue;
        addedCount += 1;
        const newBlock: GuidedBlock = {
          id: `quick-${Date.now()}-${dayId}-${Math.random().toString(36).substring(2, 6)}`,
          dayOfWeek: dayId,
          startTime: spec.startTime,
          endTime: spec.endTime,
          title: spec.title,
          category: spec.category,
          isRecurring: spec.isRecurring,
          syncToModule: spec.syncToModule,
        };
        const updated = [...existing, newBlock];
        updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
        next[dayId] = updated;
      }
      return next;
    });
    return addedCount;
  };

  const handleAssignExamStudyShift = (exam: any, shift: 'MORNING' | 'AFTERNOON') => {
    const startTime = shift === 'MORNING' ? '08:30' : '17:00';
    const endTime = shift === 'MORNING' ? '11:30' : '19:30';
    const shiftLabel = shift === 'MORNING' ? 'Turno Mañana' : 'Turno Tarde';
    const title = `Estudio ${shiftLabel}: ${exam.subjectLabel}`;
    const added = addQuickBlockToDays([currentDay.id], {
      startTime,
      endTime,
      title,
      category: 'ACADEMIC',
      isRecurring: false,
      syncToModule: true,
    });
    if (added > 0) {
      showTempFeedback(`"${title}" asignado a ${currentDay.name} (${startTime} - ${endTime}).`);
    } else {
      showTempFeedback(`Ese bloque de estudio ya estaba asignado en ${currentDay.name}.`);
    }
  };

  const handleAddProtectedTradingWeek = () => {
    const weekdays = [1, 2, 3, 4, 5];
    const added = addQuickBlockToDays(weekdays, {
      startTime: '10:00',
      endTime: '11:00',
      title: 'Trading & Análisis Inversiones',
      category: 'TRADING',
      isRecurring: true,
      syncToModule: true,
    });
    if (added > 0) {
      showTempFeedback(`Bloque protegido de Trading (10:00 - 11:00) cargado en ${added} días (Lun–Vie).`);
    } else {
      showTempFeedback('Los bloques protegidos de Trading Lun–Vie ya están cargados.');
    }
  };

  const handleAddProtectedTradingToday = () => {
    const added = addQuickBlockToDays([currentDay.id], {
      startTime: '10:00',
      endTime: '11:00',
      title: 'Trading & Análisis Inversiones',
      category: 'TRADING',
      isRecurring: true,
      syncToModule: true,
    });
    if (added > 0) {
      showTempFeedback(`Bloque de Trading (10:00 - 11:00) agregado a ${currentDay.name}.`);
    } else {
      showTempFeedback(`Trading (10:00 - 11:00) ya estaba en ${currentDay.name}.`);
    }
  };

  const handleRestoreFixedRoutines = () => {
    if (savedFixedRoutines.length === 0) return;
    let added = 0;
    setBlocksByDay((prev) => {
      const next = { ...prev };
      for (const r of savedFixedRoutines) {
        const d = typeof r.dayOfWeek === 'number' ? r.dayOfWeek : 1;
        const sTime = r.startTime || '08:00';
        const eTime = r.endTime || '09:00';
        const title = r.title || 'Cursada / Horario Fijo';
        const existing = next[d] || [];
        const dup = existing.some(
          (b) => b.startTime === sTime && b.title.trim().toLowerCase() === title.trim().toLowerCase()
        );
        if (dup) continue;
        added += 1;
        next[d] = [
          ...existing,
          {
            id: `restored-${Date.now()}-${d}-${Math.random().toString(36).substring(2, 6)}`,
            dayOfWeek: d,
            startTime: sTime,
            endTime: eTime,
            title,
            category: mapRawCategoryToGuided(r.category),
            isRecurring: true,
            syncToModule: true,
          },
        ].sort((a, b) => a.startTime.localeCompare(b.startTime));
      }
      return next;
    });
    showTempFeedback(
      added > 0
        ? `${added} horarios fijos / cursadas restaurados en la semana.`
        : 'Tus horarios fijos y cursadas ya estaban cargados.'
    );
  };

  // Resetear edición y menús al cambiar de día
  useEffect(() => {
    setEditingBlockId(null);
    setNewTitle('');
    setShowCopyDayMenu(false);
    setSelectedCopyTargetDays([]);
    setOpenBlockCopyMenuId(null);
    setShowOtherDaysSelectorForBlockId(null);
  }, [currentDayIndex]);

  // Ajustar hora sugerida cuando cambia el día o los bloques (si no estamos editando)
  useEffect(() => {
    if (editingBlockId) return;
    const dayBlocks = blocksByDay[currentDay.id] || [];
    if (dayBlocks.length > 0) {
      const lastBlock = dayBlocks[dayBlocks.length - 1];
      setNewStartTime(lastBlock.endTime);
      const [h, m] = lastBlock.endTime.split(':').map(Number);
      const nextH = Math.min(23, (h || 8) + 1);
      setNewEndTime(`${String(nextH).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`);
    } else {
      setNewStartTime('08:00');
      setNewEndTime('09:00');
    }
  }, [currentDayIndex, blocksByDay, editingBlockId]);

  // Cerrar menús contextuales al hacer clic fuera
  useEffect(() => {
    if (!showCopyDayMenu && !openBlockCopyMenuId) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-copy-menu-root]')) {
        setShowCopyDayMenu(false);
        setOpenBlockCopyMenuId(null);
        setShowOtherDaysSelectorForBlockId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showCopyDayMenu, openBlockCopyMenuId]);

  // Manejador para agregar o actualizar actividad
  const handleSaveActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
      setError('Por favor escribe qué vas a hacer en ese horario.');
      return;
    }

    if (newEndTime <= newStartTime) {
      setError('La hora de fin debe ser posterior a la hora de inicio.');
      return;
    }

    setError(null);

    const dayId = currentDay.id;
    const existingDayBlocks = blocksByDay[dayId] || [];

    if (editingBlockId) {
      // Editar bloque existente
      const updated = existingDayBlocks.map((b) =>
        b.id === editingBlockId
          ? {
              ...b,
              startTime: newStartTime,
              endTime: newEndTime,
              title: cleanTitle,
              category: newCategory,
              isRecurring: newIsRecurring,
              syncToModule: newSyncToModule,
            }
          : b
      );
      updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
      setBlocksByDay({ ...blocksByDay, [dayId]: updated });
      setEditingBlockId(null);
      setNewTitle('');
    } else {
      // Crear nuevo bloque
      const newBlock: GuidedBlock = {
        id: `block-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        dayOfWeek: dayId,
        startTime: newStartTime,
        endTime: newEndTime,
        title: cleanTitle,
        category: newCategory,
        isRecurring: newIsRecurring,
        syncToModule: newSyncToModule,
      };

      const updated = [...existingDayBlocks, newBlock];
      updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
      setBlocksByDay({ ...blocksByDay, [dayId]: updated });
      setNewTitle('');
    }
  };

  // Cargar bloque para edición
  const handleEditBlock = (block: GuidedBlock) => {
    setEditingBlockId(block.id);
    setNewStartTime(block.startTime);
    setNewEndTime(block.endTime);
    setNewTitle(block.title);
    setNewCategory(block.category);
    setNewIsRecurring(block.isRecurring);
    setNewSyncToModule(block.syncToModule);
  };

  // Cancelar edición
  const handleCancelEdit = () => {
    setEditingBlockId(null);
    setNewTitle('');
    const dayBlocks = blocksByDay[currentDay.id] || [];
    if (dayBlocks.length > 0) {
      const last = dayBlocks[dayBlocks.length - 1];
      setNewStartTime(last.endTime);
    } else {
      setNewStartTime('08:00');
    }
  };

  // Eliminar bloque
  const handleDeleteBlock = async (blockId: string) => {
    const dayId = currentDay.id;
    const filtered = (blocksByDay[dayId] || []).filter((b) => b.id !== blockId);
    setBlocksByDay({ ...blocksByDay, [dayId]: filtered });
    if (editingBlockId === blockId) {
      handleCancelEdit();
    }
  };

  // Copiar bloques del día anterior
  const handleCopyFromPreviousDay = () => {
    if (currentDayIndex === 0) return;
    const prevDay = DAYS[currentDayIndex - 1];
    const prevBlocks = blocksByDay[prevDay.id] || [];

    if (prevBlocks.length === 0) {
      setError(`No hay bloques registrados en el día anterior (${prevDay.name}) para copiar.`);
      return;
    }

    const dayId = currentDay.id;
    const cloned = prevBlocks.map((b) => ({
      ...b,
      id: `clone-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      dayOfWeek: dayId,
    }));

    setBlocksByDay({ ...blocksByDay, [dayId]: cloned });
    setError(null);
  };

  // Alternar día destino en el menú "Copiar todo el [Día] a..."
  const handleToggleCopyTargetDay = (dayId: number) => {
    setSelectedCopyTargetDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  // Confirmar copia de día completo a los días seleccionados
  const handleConfirmCopyDay = async () => {
    const sourceBlocks = blocksByDay[currentDay.id] || [];
    if (sourceBlocks.length === 0) {
      setError(`No hay bloques en ${currentDay.name} para copiar.`);
      setShowCopyDayMenu(false);
      return;
    }
    if (selectedCopyTargetDays.length === 0) {
      setError('Selecciona al menos un día destino.');
      return;
    }

    try {
      setCopyingDay(true);
      setError(null);

      // Llamar al endpoint de copia por lote en el backend
      try {
        await api.copyPlannerBlocks({
          sourceDay: currentDay.id,
          targetDays: selectedCopyTargetDays,
          replaceExisting: replaceTargetDays,
        });
      } catch (apiErr) {
        console.warn('copyPlannerBlocks backend sync warning:', apiErr);
      }

      // Actualizar al instante la vista de los días destino con nuevos IDs únicos editables
      setBlocksByDay((prev) => {
        const next = { ...prev };
        for (const targetDayId of selectedCopyTargetDays) {
          const clonedBlocks = sourceBlocks.map((b, idx) => ({
            ...b,
            id: `clone-${Date.now()}-${targetDayId}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
            dayOfWeek: targetDayId,
          }));

          if (replaceTargetDays) {
            next[targetDayId] = clonedBlocks.sort((a, b) => a.startTime.localeCompare(b.startTime));
          } else {
            const existing = next[targetDayId] || [];
            const merged = [...existing, ...clonedBlocks];
            merged.sort((a, b) => a.startTime.localeCompare(b.startTime));
            next[targetDayId] = merged;
          }
        }
        return next;
      });

      const targetNames = DAYS.filter((d) => selectedCopyTargetDays.includes(d.id))
        .map((d) => d.short)
        .join(', ');
      setCopyFeedback(`Bloques de ${currentDay.name} copiados a: ${targetNames}.`);
      setTimeout(() => setCopyFeedback(null), 4000);

      setShowCopyDayMenu(false);
      setSelectedCopyTargetDays([]);
    } finally {
      setCopyingDay(false);
    }
  };

  // Duplicar bloque individual en el mismo día (con nueva ID independiente)
  const handleDuplicateBlockSameDay = (block: GuidedBlock) => {
    const dayId = currentDay.id;
    const clonedBlock: GuidedBlock = {
      ...block,
      id: `clone-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      dayOfWeek: dayId,
    };

    setBlocksByDay((prev) => {
      const updated = [...(prev[dayId] || []), clonedBlock];
      updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
      return { ...prev, [dayId]: updated };
    });

    setOpenBlockCopyMenuId(null);
    setShowOtherDaysSelectorForBlockId(null);
    handleEditBlock(clonedBlock);
    setCopyFeedback(`"${block.title}" duplicado. Ajusta el horario abajo y guarda los cambios.`);
    setTimeout(() => setCopyFeedback(null), 4000);
  };

  // Copiar bloque individual a otro día (con nueva ID independiente)
  const handleCopyBlockToDay = (block: GuidedBlock, targetDayId: number) => {
    const clonedBlock: GuidedBlock = {
      ...block,
      id: `clone-${Date.now()}-${targetDayId}-${Math.random().toString(36).substring(2, 7)}`,
      dayOfWeek: targetDayId,
    };

    setBlocksByDay((prev) => {
      const updated = [...(prev[targetDayId] || []), clonedBlock];
      updated.sort((a, b) => a.startTime.localeCompare(b.startTime));
      return { ...prev, [targetDayId]: updated };
    });

    const targetDayName = DAYS.find((d) => d.id === targetDayId)?.name || 'otro día';
    setOpenBlockCopyMenuId(null);
    setShowOtherDaysSelectorForBlockId(null);
    setCopyFeedback(`"${block.title}" copiado a ${targetDayName}.`);
    setTimeout(() => setCopyFeedback(null), 3500);
  };

  // Total de bloques acumulados en los 7 días
  const totalBlocksCount = useMemo(() => {
    return Object.values(blocksByDay).reduce((acc, curr) => acc + curr.length, 0);
  }, [blocksByDay]);

  // Guardar y sincronizar semana completa
  const handleSaveGuidedWeek = async () => {
    if (saving) return;

    // Aplanar todos los bloques de los 7 días
    const allBlocks: GuidedBlock[] = [];
    Object.values(blocksByDay).forEach((list) => {
      list.forEach((b) => allBlocks.push(b));
    });

    if (allBlocks.length === 0) {
      setError('Por favor agrega al menos 1 actividad antes de guardar tu semana.');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const payload = {
        startDate,
        blocks: allBlocks.map((b) => ({
          dayOfWeek: b.dayOfWeek,
          startTime: b.startTime,
          endTime: b.endTime,
          title: b.title,
          category: b.category,
          isRecurring: b.isRecurring,
          syncToModule: b.syncToModule,
        })),
      };

      const res = await api.saveGuidedWeek(payload);

      if (res && res.success) {
        dismissModalForWeek();
        setSuccessInfo(res);
        if (res.user && updateUser) {
          updateUser(res.user);
        } else if (updateUser) {
          updateUser({ hasCompletedOnboarding: true });
        }
        if (onPlanApplied && res.user) {
          onPlanApplied(res.user);
        }
        if (onSuccess) {
          onSuccess();
        }
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        throw new Error(res?.error || 'No se pudo guardar la semana guiada.');
      }
    } catch (e: any) {
      console.error('Error saving guided week:', e);
      setError(e.message || 'Error al conectar con el servidor.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const currentDayBlocks = blocksByDay[currentDay.id] || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-[#12161f] border border-[#30363d] w-full max-w-4xl rounded-none sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col text-white h-[100dvh] sm:h-auto sm:max-h-[90dvh]">
        
        {/* Header Modal */}
        <div className="p-3 sm:p-5 sm:px-6 border-b border-[#30363d] bg-[#0d1117] flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#e50914]/15 border border-[#e50914]/40 flex items-center justify-center text-[#e50914] shadow-lg shadow-[#e50914]/20 shrink-0">
                {ritualMode || sundayRitualStatus?.isSundayEvening ? (
                  <Moon className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                ) : (
                  <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-[#e50914]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-[#e50914]">
                    {ritualMode || sundayRitualStatus?.isSundayEvening
                      ? '🌙 Ritual Dominical • Planificación Semanal'
                      : 'Planificador Día por Día'}
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-bold text-zinc-500 hidden sm:inline">
                    • Finales, Cursadas, Estudio Mañana/Tarde & Trading
                  </span>
                </div>
                <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-white leading-tight truncate">
                  {ritualMode || sundayRitualStatus?.isSundayEvening
                    ? 'Armá tu Semana Entrante Paso a Paso'
                    : 'Construí tu Semana Paso a Paso'}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Selector rápido de semana (Actual vs Entrante) */}
              <div className="hidden sm:flex items-center bg-[#161b22] border border-[#30363d] rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setStartDate(currentWeekMondayStr)}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    startDate === currentWeekMondayStr
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Esta Semana ({currentWeekMondayStr.slice(5)})
                </button>
                <button
                  type="button"
                  onClick={() => setStartDate(nextWeekMondayStr)}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    startDate === nextWeekMondayStr
                      ? 'bg-[#e50914] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Próx. Lunes ({nextWeekMondayStr.slice(5)})
                </button>
              </div>

              <button
                onClick={handleClose}
                className="text-zinc-400 hover:text-white p-2 rounded-xl hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex sm:hidden items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setStartDate(currentWeekMondayStr)}
              className={`flex-1 py-1.5 rounded-lg font-bold border ${
                startDate === currentWeekMondayStr
                  ? 'bg-white text-black border-white'
                  : 'bg-[#161b22] text-zinc-400 border-[#30363d]'
              }`}
            >
              Esta ({currentWeekMondayStr.slice(5)})
            </button>
            <button
              type="button"
              onClick={() => setStartDate(nextWeekMondayStr)}
              className={`flex-1 py-1.5 rounded-lg font-bold border ${
                startDate === nextWeekMondayStr
                  ? 'bg-[#e50914] text-white border-[#e50914]'
                  : 'bg-[#161b22] text-zinc-400 border-[#30363d]'
              }`}
            >
              Próx. Lunes ({nextWeekMondayStr.slice(5)})
            </button>
          </div>
        </div>

        {/* Barra Superior de 7 Días con Contador */}
        <div className="grid grid-cols-7 gap-1 border-b border-[#30363d] bg-[#161b22] p-1 sm:px-3 text-xs font-bold shrink-0">
          {DAYS.map((d, idx) => {
            const count = (blocksByDay[d.id] || []).length;
            const isActive = idx === currentDayIndex;

            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setCurrentDayIndex(idx)}
                className={`py-2 sm:py-3 px-1 sm:px-2 rounded-lg sm:rounded-xl flex flex-col items-center justify-center gap-0.5 sm:gap-1 border-b-2 transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#e50914] text-white bg-white/10 shadow-inner'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span className="text-xs sm:text-sm font-extrabold">{d.short}</span>
                  <span
                    className={`text-[9px] sm:text-[10px] px-1 sm:px-1.5 py-0.2 rounded-full font-mono font-bold ${
                      count > 0
                        ? isActive
                          ? 'bg-[#e50914] text-white'
                          : 'bg-zinc-700 text-zinc-200'
                        : 'bg-zinc-800/80 text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <span className="text-[9px] text-zinc-500 hidden sm:inline">{d.name}</span>
              </button>
            );
          })}
        </div>

        {/* Alerta de Error o Éxito */}
        {error && (
          <div className="mx-3 sm:mx-6 mt-3 sm:mt-4 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between shrink-0">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-amber-400 hover:text-white ml-2">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successInfo && (
          <div className="mx-3 sm:mx-6 mt-3 sm:mt-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>
              ¡Semana guardada con éxito! Se sincronizaron {successInfo.slotsCount} bloques en tu calendario.
            </span>
          </div>
        )}

        {copyFeedback && (
          <div className="mx-3 sm:mx-6 mt-3 sm:mt-4 p-2.5 px-3 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-200 text-xs flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-sky-400" />
              <span>{copyFeedback}</span>
            </div>
            <button onClick={() => setCopyFeedback(null)} className="text-sky-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Contenido Principal Scrollable */}
        <div className="flex-1 overflow-y-auto min-h-0 px-3 py-4 sm:p-6 space-y-4 sm:space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <RotateCcw className="w-7 h-7 text-[#e50914] animate-spin" />
              <p className="text-xs text-zinc-400 font-medium">Cargando tus horarios actuales...</p>
            </div>
          ) : (
            <div className="space-y-5">

              {/* Panel: Finales Persistentes + Estudio Mañana/Tarde + Trading Protegido */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Columna Finales y Exámenes Futuros */}
                <div className="lg:col-span-7 p-3.5 rounded-2xl bg-[#161b22] border border-purple-500/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CapIcon className="w-4 h-4 text-purple-400 shrink-0" />
                      <span className="text-xs font-extrabold text-white">
                        Finales y Parciales Persistentes ({upcomingExams.length})
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-400 font-mono">
                      1 clic para asignar en {currentDay.short}
                    </span>
                  </div>

                  {upcomingExams.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {upcomingExams.map((exam) => (
                        <div
                          key={exam.id}
                          className="p-2.5 rounded-xl bg-[#0d1117] border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-white truncate">
                                {exam.subjectLabel}
                              </span>
                              <span
                                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                  exam.diffDays <= 3
                                    ? 'bg-red-500/15 text-red-300 border-red-500/40'
                                    : exam.diffDays <= 14
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                    : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                }`}
                              >
                                {exam.countdownLabel}
                              </span>
                            </div>
                            <span className="text-[10px] text-zinc-500 font-mono block mt-0.5">
                              {exam.examTypeLabel} • {exam.dateStr}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAssignExamStudyShift(exam, 'MORNING')}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                              title={`Agregar Estudio Mañana (08:30 - 11:30) en ${currentDay.name}`}
                            >
                              <Sun className="w-3 h-3 text-amber-400" />
                              <span>Mañana 08:30</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAssignExamStudyShift(exam, 'AFTERNOON')}
                              className="px-2.5 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                              title={`Agregar Estudio Tarde (17:00 - 19:30) en ${currentDay.name}`}
                            >
                              <Sunset className="w-3 h-3 text-purple-400" />
                              <span>Tarde 17:00</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500 py-1">
                      Sin exámenes futuros cargados. Podés cargar tus Finales una única vez en la pestaña Académico.
                    </p>
                  )}
                </div>

                {/* Columna Accesos Rápidos Trading & Cursadas */}
                <div className="lg:col-span-5 p-3.5 rounded-2xl bg-[#161b22] border border-teal-500/30 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-teal-400 shrink-0" />
                    <span className="text-xs font-extrabold text-white">
                      Bloques Protegidos (1 Clic)
                    </span>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleAddProtectedTradingWeek}
                      className="w-full px-3 py-2 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-200 text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-teal-400" />
                        <span>Trading Protegido (Lun–Vie)</span>
                      </span>
                      <span className="text-[10px] font-mono text-teal-300">10:00–11:00</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleAddProtectedTradingToday}
                        className="px-2.5 py-2 rounded-xl bg-[#0d1117] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[11px] font-bold transition-colors cursor-pointer truncate"
                      >
                        + Trading {currentDay.short}
                      </button>

                      <button
                        type="button"
                        onClick={handleRestoreFixedRoutines}
                        disabled={savedFixedRoutines.length === 0}
                        className="px-2.5 py-2 rounded-xl bg-[#0d1117] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed truncate"
                        title="Cargar horarios fijos y cursadas guardadas"
                      >
                        🎓 Fijos ({savedFixedRoutines.length})
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Encabezado del Día Actual + Botón Copiar del Día Anterior */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#161b22] border border-[#30363d]">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-white uppercase tracking-wider">
                      Actividades del {currentDay.name}
                    </h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                      {currentDayBlocks.length} {currentDayBlocks.length === 1 ? 'bloque' : 'bloques'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Definí tu jornada horaria para este día. El sistema creará los bloques y tareas correspondientes.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                  {currentDayIndex > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyFromPreviousDay}
                      className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-zinc-700"
                      title={`Copiar todos los bloques de ${DAYS[currentDayIndex - 1].name}`}
                    >
                      <Copy className="w-3.5 h-3.5 text-zinc-400" />
                      <span>Copiar de {DAYS[currentDayIndex - 1].short}</span>
                    </button>
                  )}

                  {/* Botón Copiar Día Completo a otros días */}
                  <div className="relative" data-copy-menu-root>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenBlockCopyMenuId(null);
                        setShowOtherDaysSelectorForBlockId(null);
                        setShowCopyDayMenu((prev) => !prev);
                      }}
                      disabled={currentDayBlocks.length === 0}
                      className="px-3 py-1.5 rounded-xl bg-[#0d1117] hover:bg-zinc-800 text-zinc-100 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed"
                      title={`Copiar todo el ${currentDay.name} a otros días`}
                    >
                      <span>📋 Copiar de otro día</span>
                    </button>

                    {showCopyDayMenu && (
                      <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[#0d1117] border border-zinc-700 shadow-2xl p-4 z-30 space-y-3">
                        <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                          <span className="text-xs font-extrabold text-white">
                            Copiar todo el {currentDay.name} a...
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowCopyDayMenu(false)}
                            className="text-zinc-400 hover:text-white p-0.5 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCopyTargetDays(
                                DAYS.filter((d) => [1, 2, 3, 4, 5].includes(d.id) && d.id !== currentDay.id).map(
                                  (d) => d.id
                                )
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer"
                          >
                            Lun–Vie
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCopyTargetDays(DAYS.filter((d) => d.id !== currentDay.id).map((d) => d.id))
                            }
                            className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer"
                          >
                            Todos
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedCopyTargetDays([])}
                            className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 font-semibold cursor-pointer ml-auto"
                          >
                            Limpiar
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          {DAYS.filter((d) => d.id !== currentDay.id).map((d) => {
                            const checked = selectedCopyTargetDays.includes(d.id);
                            const count = (blocksByDay[d.id] || []).length;
                            return (
                              <label
                                key={d.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-xs cursor-pointer transition-all ${
                                  checked
                                    ? 'bg-[#e50914]/15 border-[#e50914]/60 text-white font-bold'
                                    : 'bg-[#161b22] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleToggleCopyTargetDay(d.id)}
                                    className="rounded border-zinc-600 text-[#e50914] focus:ring-0 w-3.5 h-3.5"
                                  />
                                  <span>{d.name}</span>
                                </span>
                                <span className="text-[10px] font-mono text-zinc-500">{count}</span>
                              </label>
                            );
                          })}
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer select-none pt-1">
                          <input
                            type="checkbox"
                            checked={replaceTargetDays}
                            onChange={(e) => setReplaceTargetDays(e.target.checked)}
                            className="rounded border-zinc-600 text-[#e50914] focus:ring-0 w-3.5 h-3.5"
                          />
                          <span>Reemplazar bloques existentes en días destino</span>
                        </label>

                        <button
                          type="button"
                          onClick={handleConfirmCopyDay}
                          disabled={copyingDay || selectedCopyTargetDays.length === 0}
                          className="w-full py-2 rounded-xl bg-[#e50914] hover:bg-[#b80710] text-white text-xs font-extrabold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                        >
                          {copyingDay ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                              <span>Copiando...</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                Copiar a {selectedCopyTargetDays.length}{' '}
                                {selectedCopyTargetDays.length === 1 ? 'día' : 'días'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Lista de Bloques del Día Actual */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                  Cronograma de {currentDay.name}:
                </span>

                {currentDayBlocks.length > 0 ? (
                  <div className="space-y-2">
                    {currentDayBlocks.map((b) => {
                      const catInfo = CATEGORIES.find((c) => c.key === b.category) || CATEGORIES[0];
                      const IconComponent = catInfo.icon;

                      return (
                        <div
                          key={b.id}
                          className={`p-3.5 rounded-2xl bg-[#161b22] border border-[#30363d] border-l-4 ${catInfo.border} flex items-center justify-between gap-3 transition-all`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-[#0d1117] border border-zinc-800 flex items-center justify-center shrink-0">
                              <IconComponent className="w-4 h-4 text-zinc-300" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-white block truncate">{b.title}</span>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[11px] font-mono text-zinc-400">
                                  {b.startTime} - {b.endTime}
                                </span>
                                <span className={`text-[9px] font-bold px-2 py-0.2 rounded border font-mono ${catInfo.badge}`}>
                                  {catInfo.label}
                                </span>
                                {b.isRecurring && (
                                  <span className="text-[9px] font-mono text-zinc-500 hidden sm:inline">
                                    • Semanal
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 relative" data-copy-menu-root>
                            <button
                              type="button"
                              onClick={() => {
                                setShowCopyDayMenu(false);
                                if (openBlockCopyMenuId === b.id) {
                                  setOpenBlockCopyMenuId(null);
                                  setShowOtherDaysSelectorForBlockId(null);
                                } else {
                                  setOpenBlockCopyMenuId(b.id);
                                  setShowOtherDaysSelectorForBlockId(null);
                                }
                              }}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer text-xs leading-none"
                              title="Copiar / Duplicar actividad"
                            >
                              📋
                            </button>

                            {openBlockCopyMenuId === b.id && (
                              <div className="absolute right-0 top-9 w-60 rounded-2xl bg-[#0d1117] border border-zinc-700 shadow-2xl p-2 z-30 space-y-1">
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateBlockSameDay(b)}
                                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                  <span>Duplicar en este día</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowOtherDaysSelectorForBlockId((prev) => (prev === b.id ? null : b.id))
                                  }
                                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors flex items-center justify-between cursor-pointer"
                                >
                                  <span className="flex items-center gap-2">
                                    <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    <span>Copiar a otro día...</span>
                                  </span>
                                  <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                                </button>

                                {showOtherDaysSelectorForBlockId === b.id && (
                                  <div className="px-2 pt-1.5 pb-1 border-t border-zinc-800">
                                    <span className="text-[10px] font-bold text-zinc-500 uppercase block mb-1.5">
                                      Elegir día destino:
                                    </span>
                                    <div className="grid grid-cols-7 gap-1">
                                      {DAYS.map((d) => {
                                        const isSameDay = d.id === currentDay.id;
                                        return (
                                          <button
                                            key={d.id}
                                            type="button"
                                            disabled={isSameDay}
                                            onClick={() => handleCopyBlockToDay(b, d.id)}
                                            className={`py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                                              isSameDay
                                                ? 'bg-zinc-900 text-zinc-600 cursor-not-allowed'
                                                : 'bg-zinc-800 hover:bg-[#e50914] text-zinc-200 hover:text-white cursor-pointer'
                                            }`}
                                            title={isSameDay ? 'Día actual' : `Copiar a ${d.name}`}
                                          >
                                            {d.short.charAt(0)}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleEditBlock(b)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                              title="Editar bloque"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBlock(b.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Eliminar bloque"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-[#161b22]/50 border border-dashed border-zinc-800 text-center space-y-1 text-xs text-zinc-400">
                    <Clock className="w-6 h-6 text-zinc-600 mx-auto mb-1" />
                    <p className="font-semibold text-zinc-300">Día libre o sin actividades programadas.</p>
                    <p className="text-[11px] text-zinc-500">
                      Usa el formulario de abajo para sumar tu primer bloque horario en {currentDay.name}.
                    </p>
                  </div>
                )}
              </div>

              {/* Formulario Rápido "+ Agregar actividad en [Día]" */}
              <div className="p-5 rounded-2xl bg-[#161b22] border border-[#30363d] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#e50914]" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                      {editingBlockId ? `Editar actividad en ${currentDay.name}` : `+ Agregar actividad en ${currentDay.name}`}
                    </h4>
                  </div>
                  {editingBlockId && (
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveActivity} className="space-y-4">
                  {/* Rango Horario */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                        Desde
                      </label>
                      <input
                        type="time"
                        value={newStartTime}
                        onChange={(e) => setNewStartTime(e.target.value)}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e50914]"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                        Hasta
                      </label>
                      <input
                        type="time"
                        value={newEndTime}
                        onChange={(e) => setNewEndTime(e.target.value)}
                        className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e50914]"
                        required
                      />
                    </div>
                  </div>

                  {/* Nombre de la actividad */}
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-1">
                      ¿Qué vas a hacer?
                    </label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Ej: Cursada Matemática, Gimnasio, Leer 30 min, Trabajo Oficina..."
                      className="w-full bg-[#0d1117] border border-zinc-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#e50914]"
                      required
                    />
                  </div>

                  {/* Selector Visual de Módulo / Categoría con Íconos */}
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block mb-2">
                      Módulo / Categoría Vinculada:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CATEGORIES.map((cat) => {
                        const isSelected = newCategory === cat.key;
                        const CatIcon = cat.icon;

                        return (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => setNewCategory(cat.key)}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                              isSelected
                                ? 'bg-white/10 border-white text-white shadow-sm'
                                : 'bg-[#0d1117] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                            }`}
                          >
                            <CatIcon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#e50914]' : 'text-zinc-400'}`} />
                            <div className="min-w-0">
                              <span className="text-xs font-bold block truncate">{cat.label}</span>
                              <span className="text-[9px] text-zinc-500 block truncate">{cat.sub}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Opciones Adicionales */}
                  <div className="p-3 rounded-xl bg-[#0d1117] border border-zinc-800 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newIsRecurring}
                        onChange={(e) => setNewIsRecurring(e.target.checked)}
                        className="rounded border-zinc-700 text-[#e50914] focus:ring-0 w-3.5 h-3.5"
                      />
                      <span className="text-xs font-semibold text-zinc-200">
                        Repetir todas las semanas (Guardar como Horario Fijo)
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newSyncToModule}
                        onChange={(e) => setNewSyncToModule(e.target.checked)}
                        className="rounded border-zinc-700 text-[#e50914] focus:ring-0 w-3.5 h-3.5"
                      />
                      <span className="text-xs font-semibold text-zinc-200">
                        Vincular y activar automáticamente en el módulo{' '}
                        <strong className="text-white">
                          {CATEGORIES.find((c) => c.key === newCategory)?.label}
                        </strong>
                      </span>
                    </label>
                    <p className="text-[10px] text-zinc-500 pl-5">
                      {newCategory === 'FITNESS' || newCategory === 'READING'
                        ? 'Se creará un hábito en tu tracker para registrar tu progreso diario.'
                        : newCategory === 'PROJECTS' || newCategory === 'WORK'
                        ? 'Se añadirá una tarea pendiente en tu tablero Kanban para detallar luego.'
                        : newCategory === 'TRADING'
                        ? 'Bloque protegido en tu calendario para trading, cuentas prop e inversiones.'
                        : newCategory === 'ACADEMIC'
                        ? 'Se registrará en tu cursada universitaria y materias activas.'
                        : 'Quedará registrado como bloque personal en tu calendario.'}
                    </p>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold transition-all cursor-pointer shadow-md flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{editingBlockId ? 'Actualizar Actividad' : 'Guardar Actividad en este Día'}</span>
                    </button>
                  </div>
                </form>
              </div>

            </div>
          )}
        </div>

        {/* Footer Actions con Navegación y Botón de Cierre */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 sm:px-6 border-t border-zinc-800 bg-[#0d1117] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <button
              type="button"
              onClick={() => setCurrentDayIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentDayIndex === 0}
              className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                currentDayIndex === 0
                  ? 'opacity-30 cursor-not-allowed text-zinc-600'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Anterior</span>
            </button>

            <span className="text-xs sm:text-[11px] font-mono text-zinc-300 font-bold px-2.5 py-1 bg-zinc-800/80 rounded-lg sm:bg-transparent whitespace-nowrap">
              Día {currentDayIndex + 1}/7: {currentDay.name}
            </span>

            {currentDayIndex < 6 ? (
              <button
                type="button"
                onClick={() => setCurrentDayIndex((prev) => Math.min(6, prev + 1))}
                className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-white transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Siguiente Día</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <div className="w-[72px] sm:hidden" />
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveGuidedWeek}
            disabled={saving || totalBlocksCount === 0}
            className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${
              currentDayIndex === 6
                ? 'bg-[#e50914] hover:bg-[#b80710] text-white shadow-[#e50914]/30'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
            }`}
          >
            {saving ? (
              <>
                <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                <span>Sincronizando Módulos...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Guardar Semana ({totalBlocksCount} {totalBlocksCount === 1 ? 'bloque' : 'bloques'})</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};

export default GuidedDayByDayPlanner;
