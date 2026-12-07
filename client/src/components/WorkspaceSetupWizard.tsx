import React, { useState } from 'react';
import {
  Sparkles,
  Briefcase,
  Heart,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  X,
  Plus,
  Calendar,
  GraduationCap,
  Dumbbell,
  BookOpen,
  FolderKanban,
  Info,
  Layers,
} from 'lucide-react';
import { api, cleanOrphanStorage, cleanResidualStorageExceptAuth } from '../api/client';

export interface WorkspaceSetupWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanApplied: (updatedUser?: any) => void;
}

const WORK_TYPES = [
  'Empleado / Relación de dependencia',
  'Programador / Tech',
  'Emprendedor / Negocio propio',
  'Freelancer / Profesional independiente',
  'Comercio / Ventas',
  'Estudiante / Universidad',
  'No trabajo por ahora',
];

const WORK_RUBROS = [
  'Software & IT',
  'Finanzas & Inversiones',
  'Marketing & Comercial',
  'Diseño & Audiovisual',
  'Comercio & Retail',
  'Salud & Medicina',
  'Educación & Docencia',
  'Servicios & Oficios',
];

const HABIT_PRESETS = [
  { name: 'Gimnasio / Rutina de fuerza', category: 'FITNESS', isSports: true },
  { name: 'Correr / Cardio al aire libre', category: 'FITNESS', isSports: true },
  { name: 'Tomar 2L de agua por día', category: 'PERSONAL', isSports: false },
  { name: 'Lectura diaria (20-30 min)', category: 'READING', isSports: false },
  { name: 'Despertar a las 07:00 AM', category: 'PERSONAL', isSports: false },
  { name: 'Meditación o respiración', category: 'REST', isSports: false },
  { name: 'Caminar 10.000 pasos', category: 'FITNESS', isSports: true },
  { name: 'Desconexión digital nocturna (23:00)', category: 'REST', isSports: false },
];

const HOBBY_CHIPS = [
  'Música / Tocar instrumento',
  'Videojuegos / Gaming',
  'Cocina / Gastronomía',
  'Cine, Series & Lectura',
  'Arte / Dibujo / Fotografía',
  'Viajes & Aire libre',
  'Cripto, Trading & Finanzas',
];

export const WorkspaceSetupWizard: React.FC<WorkspaceSetupWizardProps> = ({
  isOpen,
  onClose,
  onPlanApplied,
}) => {
  // Pasos: 1 a 6
  // 1: Trabajo, 2: Estudio, 3: Proyectos, 4: Hábitos & Deporte, 5: Lectura & Pasatiempos, 6: Resumen / Confirmar
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 1. TRABAJO / ACTIVIDAD PRINCIPAL
  const [worksOrEmprends, setWorksOrEmprends] = useState<boolean>(true);
  const [selectedWorkType, setSelectedWorkType] = useState<string>('Programador / Tech');
  const [selectedRubro, setSelectedRubro] = useState<string>('Software & IT');
  const [workDetail, setWorkDetail] = useState('');

  // 2. ESTUDIO / ACADÉMICO
  const [isStudent, setIsStudent] = useState<boolean>(false);
  const isStudying = isStudent;
  const setIsStudying = setIsStudent;
  const [studyDetail, setStudyDetail] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [newSubjectInput, setNewSubjectInput] = useState('');

  // 3. PROYECTOS PERSONALES (KANBAN)
  const [hasPersonalProjects, setHasPersonalProjects] = useState<boolean>(true);
  const [project1, setProject1] = useState('LifeFlow');
  const [project2, setProject2] = useState('');
  const [project3, setProject3] = useState('');

  // 4. HÁBITOS & RUTINA FÍSICA
  const [selectedHabits, setSelectedHabits] = useState<
    Array<{ name: string; frequency: 'DAILY' | 'WEEKDAYS'; category: string; isSports: boolean }>
  >([
    { name: 'Tomar 2L de agua por día', frequency: 'DAILY', category: 'PERSONAL', isSports: false },
  ]);
  const [customHabitInput, setCustomHabitInput] = useState('');

  // 5. LECTURA Y PASATIEMPOS
  const [wantsReadingTracking, setWantsReadingTracking] = useState<boolean>(true);
  const [initialBookTitle, setInitialBookTitle] = useState('Hábitos Atómicos');
  const [initialBookAuthor, setInitialBookAuthor] = useState('James Clear');
  const [selectedHobbies, setSelectedHobbies] = useState<string[]>(['Música / Tocar instrumento', 'Videojuegos / Gaming']);
  const [hobbyDetail, setHobbyDetail] = useState('');

  if (!isOpen) return null;

  // Manejo de materias
  const handleAddSubject = () => {
    const val = newSubjectInput.trim();
    if (val && !subjects.includes(val)) {
      setSubjects([...subjects, val]);
      setNewSubjectInput('');
    }
  };

  const handleRemoveSubject = (index: number) => {
    setSubjects(subjects.filter((_, i) => i !== index));
  };

  // Manejo de hábitos
  const toggleHabitPreset = (preset: typeof HABIT_PRESETS[0]) => {
    const exists = selectedHabits.find((h) => h.name === preset.name);
    if (exists) {
      setSelectedHabits(selectedHabits.filter((h) => h.name !== preset.name));
    } else {
      setSelectedHabits([
        ...selectedHabits,
        {
          name: preset.name,
          frequency: preset.isSports ? 'WEEKDAYS' : 'DAILY',
          category: preset.category,
          isSports: preset.isSports,
        },
      ]);
    }
  };

  const handleAddCustomHabit = () => {
    const val = customHabitInput.trim();
    if (val && !selectedHabits.find((h) => h.name.toLowerCase() === val.toLowerCase())) {
      setSelectedHabits([
        ...selectedHabits,
        {
          name: val,
          frequency: 'DAILY',
          category: 'PERSONAL',
          isSports: false,
        },
      ]);
      setCustomHabitInput('');
    }
  };

  // Manejo de pasatiempos
  const toggleHobby = (chip: string) => {
    setSelectedHobbies((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  // Calcular módulos resultantes
  const calculateEnabledModules = (): string[] => {
    const mods = new Set<string>(['HABITS', 'TASKS', 'PLANNER']);

    // 1. Trabajo
    if (worksOrEmprends && selectedWorkType !== 'No trabajo por ahora') {
      mods.add('WORK');
    }

    // 2. Estudio (Explícito o detectado por carrera/materias)
    if (isStudent || isStudying || studyDetail.trim().length > 0 || subjects.length > 0) {
      mods.add('ACADEMIC');
    }

    // 3. Proyectos
    if (hasPersonalProjects) {
      mods.add('PROJECTS');
    }

    // 4. Fitness
    const hasSports = selectedHabits.some((h) => h.isSports);
    if (hasSports) {
      mods.add('FITNESS');
    }

    // 5. Lectura
    if (wantsReadingTracking) {
      mods.add('READING');
    }

    // 5b. Pasatiempos
    if (selectedHobbies.length > 0 || hobbyDetail.trim().length > 0) {
      mods.add('HOBBIES');
    }

    return Array.from(mods);
  };

  // Aplicar configuración final
  const handleApply = async (startEmpty: boolean = false) => {
    if (applying) return;
    try {
      setApplying(true);
      setError(null);

      const enabledModules = calculateEnabledModules();
      const selectedModules = enabledModules;

      // Armar tareas según proyectos si no empieza vacío
      const tasksToCreate: Array<{ title: string; system: string; priority: string }> = [];
      if (!startEmpty && hasPersonalProjects) {
        const rawProjects = [project1, project2, project3].map((p) => p.trim()).filter(Boolean);
        rawProjects.forEach((proj) => {
          tasksToCreate.push({
            title: `Configurar objetivos y roadmap inicial de ${proj}`,
            system: proj,
            priority: 'IMPORTANT',
          });
        });
      }

      // Hábitos a crear
      const habitsToCreate = startEmpty
        ? []
        : selectedHabits.map((h) => ({
            name: h.name,
            frequency: h.frequency,
            category: h.category === 'GYM' ? 'FITNESS' : h.category,
          }));

      // Materias a crear
      const subjectsToCreate = startEmpty || (!isStudying && !isStudent && studyDetail.trim().length === 0)
        ? []
        : subjects.map((s) => ({ name: s }));

      // Libros a crear
      const booksToCreate = startEmpty || !wantsReadingTracking || !initialBookTitle.trim()
        ? []
        : [
            {
              title: initialBookTitle.trim(),
              author: initialBookAuthor.trim() || 'Autor',
              totalPages: 320,
              category: 'Desarrollo Personal',
            },
          ];

      // Bloques de rutina recomendados
      const weeklyBlocksToCreate: Array<{
        title: string;
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        category: string;
      }> = [];

      if (!startEmpty) {
        if (worksOrEmprends && selectedWorkType !== 'No trabajo por ahora') {
          weeklyBlocksToCreate.push({
            title: `Deep Work — ${selectedRubro || 'Foco Principal'}`,
            dayOfWeek: 1, // Lunes
            startTime: '09:00',
            endTime: '12:00',
            category: 'WORK',
          });
        }
        if (selectedHabits.some((h) => h.isSports)) {
          weeklyBlocksToCreate.push({
            title: 'Entrenamiento & Deporte',
            dayOfWeek: 1, // Lunes
            startTime: '19:00',
            endTime: '20:30',
            category: 'FITNESS',
          });
          weeklyBlocksToCreate.push({
            title: 'Entrenamiento & Deporte',
            dayOfWeek: 3, // Miércoles
            startTime: '19:00',
            endTime: '20:30',
            category: 'FITNESS',
          });
        }
        if (wantsReadingTracking) {
          weeklyBlocksToCreate.push({
            title: 'Lectura & Desconexión',
            dayOfWeek: 0, // Domingo
            startTime: '21:30',
            endTime: '22:30',
            category: 'READING',
          });
        }
      }

      const payload = {
        workDescription: worksOrEmprends ? `${selectedWorkType} · ${selectedRubro}. ${workDetail}`.trim() : 'Sin actividad laboral',
        hobbies: selectedHobbies.length > 0 ? `${selectedHobbies.join(', ')}. ${hobbyDetail}`.trim() : hobbyDetail.trim(),
        enabledModules,
        selectedModules,
        isStudent: isStudent || isStudying || studyDetail.trim().length > 0,
        studyDetail: studyDetail.trim(),
        habits: habitsToCreate,
        tasks: tasksToCreate,
        weeklyBlocks: weeklyBlocksToCreate,
        subjects: subjectsToCreate,
        books: booksToCreate,
      };

      const res = await api.applyAiPlan(payload);

      if (res && res.success) {
        const updatedUser = res.user;
        if (updatedUser) {
          localStorage.setItem('lifeflow_user', JSON.stringify(updatedUser));
          cleanOrphanStorage(updatedUser.id);
        }
        onPlanApplied(updatedUser);
        onClose();
      } else {
        throw new Error('No se pudo confirmar el guardado.');
      }
    } catch (err: any) {
      console.error('Error applying onboarding plan:', err);
      setError(err.message || 'Error al guardar la configuración.');
    } finally {
      setApplying(false);
    }
  };

  const calculatedModules = calculateEnabledModules();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="bg-[#121215] border border-[#27272A] w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between bg-[#18181B]/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E50914]/20 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                Configuración Inicial de tu Espacio
              </h2>
              <p className="text-[11px] text-zinc-400 font-medium">
                Paso {step} de 6 ·{' '}
                {step === 1 && 'Trabajo / Actividad'}
                {step === 2 && 'Estudio / Académico'}
                {step === 3 && 'Proyectos Personales'}
                {step === 4 && 'Hábitos & Deporte'}
                {step === 5 && 'Lectura & Pasatiempos'}
                {step === 6 && 'Confirmación de Arquitectura'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-zinc-800 h-1">
          <div
            className="bg-[#E50914] h-1 transition-all duration-300"
            style={{ width: `${(step / 6) * 100}%` }}
          />
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-7 space-y-6 max-h-[72vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs flex items-center gap-2.5">
              <Info className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* =========================================
              PASO 1: TRABAJO / ACTIVIDAD PRINCIPAL
             ========================================= */}
          {step === 1 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#E50914]" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    1. Trabajo / Actividad Principal
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  ¿Trabajás o emprendés actualmente? Adaptaremos los bloques de Deep Work y la gestión de tareas.
                </p>
              </div>

              {/* Selector Sí / No */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setWorksOrEmprends(true)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                    worksOrEmprends
                      ? 'bg-[#E50914]/10 border-[#E50914] text-white shadow-sm'
                      : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block">Sí, trabajo o emprendo</span>
                    <span className="text-[10px] text-zinc-400">Activa módulo WORK</span>
                  </div>
                  {worksOrEmprends && <CheckCircle2 className="w-4 h-4 text-[#E50914]" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWorksOrEmprends(false);
                    setSelectedWorkType('No trabajo por ahora');
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                    !worksOrEmprends
                      ? 'bg-[#E50914]/10 border-[#E50914] text-white shadow-sm'
                      : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block">No por el momento</span>
                    <span className="text-[10px] text-zinc-400">Enfocado en otras áreas</span>
                  </div>
                  {!worksOrEmprends && <CheckCircle2 className="w-4 h-4 text-[#E50914]" />}
                </button>
              </div>

              {worksOrEmprends && (
                <div className="space-y-4 pt-1">
                  {/* Tipo de Ocupación */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                      ¿Cuál es tu modalidad principal?
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {WORK_TYPES.filter((t) => t !== 'No trabajo por ahora').map((type) => {
                        const active = selectedWorkType === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => {
                              setSelectedWorkType(type);
                              if (type.includes('Estudiante')) {
                                setIsStudent(true);
                              }
                            }}
                            className={`px-3 py-2.5 rounded-xl text-xs font-medium text-left border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#E50914] border-[#E50914] text-white font-bold'
                                : 'bg-[#18181B] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                            }`}
                          >
                            {type}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Rubro */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                      Rubro o Industria:
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {WORK_RUBROS.map((rubro) => {
                        const active = selectedRubro === rubro;
                        return (
                          <button
                            key={rubro}
                            type="button"
                            onClick={() => setSelectedRubro(rubro)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                              active
                                ? 'bg-sky-600 border-sky-500 text-white font-bold shadow-sm'
                                : 'bg-[#18181B] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                            }`}
                          >
                            {rubro}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Input libre */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                      Detalle adicional de tu trabajo (opcional)
                    </label>
                    <input
                      type="text"
                      value={workDetail}
                      onChange={(e) => setWorkDetail(e.target.value)}
                      placeholder="Ej: Desarrollo de software fullstack en React y Node, o gestión de tienda online..."
                      className="w-full bg-[#18181B] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================
              PASO 2: ESTUDIO / ACADÉMICO (EXPLÍCITO)
             ========================================= */}
          {step === 2 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-purple-400" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      2. Estudio / Formación Académica
                    </h3>
                  </div>
                  {calculatedModules.includes('ACADEMIC') && (
                    <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-purple-950/70 border border-purple-500/50 text-purple-300">
                      ✓ Módulo ACADEMIC activo
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Pregunta clave: <strong>¿Estás estudiando actualmente?</strong>
                </p>
              </div>

              {/* Botones de decisión Sí / No */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsStudent(true)}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                    isStudent
                      ? 'bg-purple-950/30 border-purple-500 text-white shadow-md shadow-purple-950/20'
                      : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div className="space-y-1">
                    <span className="text-xs font-bold block text-purple-300">Estudiante / En Formación</span>
                    <p className="text-[11px] text-zinc-400">
                      Activa materias, cursadas, exámenes y syllabus.
                    </p>
                  </div>
                  {isStudent && <CheckCircle2 className="w-5 h-5 text-purple-400 shrink-0 ml-2" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsStudent(false);
                    setStudyDetail('');
                    setSubjects([]);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                    !isStudent
                      ? 'bg-zinc-800/60 border-zinc-500 text-white shadow-md'
                      : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div className="space-y-1">
                    <span className="text-xs font-bold block text-zinc-200">No estoy estudiando</span>
                    <p className="text-[11px] text-zinc-400">
                      Oculta y desactiva 100% el módulo Académico.
                    </p>
                  </div>
                  {!isStudent && <CheckCircle2 className="w-5 h-5 text-zinc-300 shrink-0 ml-2" />}
                </button>
              </div>

              {/* Input libre de Carrera / Especialidad */}
              <div className="space-y-1.5 p-4 rounded-2xl bg-[#18181B] border border-zinc-800">
                <label className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider block">
                  ¿Qué carrera o formación estudiás?
                </label>
                <input
                  type="text"
                  value={studyDetail}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStudyDetail(val);
                    if (val.trim().length > 0) {
                      setIsStudent(true);
                    }
                  }}
                  placeholder="Ej: Ingeniería en Sistemas, Lic. en Economía, Programación..."
                  className="w-full bg-[#121215] border border-zinc-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-400"
                />
                <p className="text-[10px] text-zinc-500">
                  Al escribir tu carrera o materias, se activa automáticamente el módulo Académico.
                </p>
              </div>

              {/* Si NO estudia: Aviso explícito */}
              {!isStudent && studyDetail.trim().length === 0 && (
                <div className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 flex items-start gap-3">
                  <Info className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-zinc-400 leading-relaxed">
                    <strong className="text-zinc-200">Módulo ACADEMIC desactivado:</strong> No verás materias, parciales ni bloques de cursada en tu menú lateral ni en el dashboard. Tu experiencia estará 100% libre de distracciones universitarias. Podrás reactivarlo en cualquier momento desde Configuración.
                  </div>
                </div>
              )}

              {/* Si SÍ estudia o escribió carrera: Carga de materias iniciales */}
              {(isStudent || studyDetail.trim().length > 0) && (
                <div className="space-y-4 p-4 rounded-2xl bg-purple-950/20 border border-purple-500/30">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-purple-200 block">
                      Materias que cursás actualmente:
                    </label>
                    <p className="text-[11px] text-zinc-400">
                      Agregá tus materias iniciales para armar tu plan de estudio.
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSubjectInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewSubjectInput(val);
                        if (val.trim().length > 0) {
                          setIsStudent(true);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubject();
                        }
                      }}
                      placeholder="Ej: Análisis Matemático, Base de Datos, Algoritmos..."
                      className="flex-1 bg-[#18181B] border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setIsStudent(true);
                        handleAddSubject();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>

                  {subjects.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {subjects.map((sub, i) => (
                        <span
                          key={i}
                          className="px-3 py-1.5 rounded-xl bg-[#18181B] border border-purple-500/40 text-purple-200 text-xs flex items-center gap-2 font-medium"
                        >
                          <span>{sub}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSubject(i)}
                            className="text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-purple-300/70 italic">
                      No has agregado materias aún (podés agregarlas luego en la sección Académico).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* =========================================
              PASO 3: PROYECTOS PERSONALES (KANBAN)
             ========================================= */}
          {step === 3 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-blue-400" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    3. Proyectos Personales & Kanban
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  ¿Tenés proyectos propios, apps o metas para gestionar en tu tablero Kanban?
                </p>
              </div>

              {/* Selector Sí / No */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setHasPersonalProjects(true)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                    hasPersonalProjects
                      ? 'bg-blue-950/30 border-blue-500 text-white shadow-sm'
                      : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block text-blue-300">Sí, tengo proyectos</span>
                    <span className="text-[10px] text-zinc-400">Activa tableros por sistema</span>
                  </div>
                  {hasPersonalProjects && <CheckCircle2 className="w-4 h-4 text-blue-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setHasPersonalProjects(false)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                    !hasPersonalProjects
                      ? 'bg-zinc-800/60 border-zinc-600 text-white shadow-sm'
                      : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block text-zinc-300">No por ahora</span>
                    <span className="text-[10px] text-zinc-400">Solo tareas generales</span>
                  </div>
                  {!hasPersonalProjects && <CheckCircle2 className="w-4 h-4 text-zinc-400" />}
                </button>
              </div>

              {hasPersonalProjects && (
                <div className="space-y-3.5 pt-1">
                  <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                    Nombra de 1 a 3 proyectos o sistemas iniciales:
                  </label>
                  
                  <div className="space-y-2.5">
                    <div>
                      <span className="text-[10px] font-mono text-blue-400 mb-1 block">Proyecto 1 (Principal):</span>
                      <input
                        type="text"
                        value={project1}
                        onChange={(e) => setProject1(e.target.value)}
                        placeholder="Ej: LifeFlow, App SaaS, Lanzamiento Web..."
                        className="w-full bg-[#18181B] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-400"
                      />
                    </div>

                    <div>
                      <span className="text-[10px] font-mono text-zinc-400 mb-1 block">Proyecto 2 (Opcional):</span>
                      <input
                        type="text"
                        value={project2}
                        onChange={(e) => setProject2(e.target.value)}
                        placeholder="Ej: Trading Bot, Renovación Casa..."
                        className="w-full bg-[#18181B] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-400"
                      />
                    </div>

                    <div>
                      <span className="text-[10px] font-mono text-zinc-400 mb-1 block">Proyecto 3 (Opcional):</span>
                      <input
                        type="text"
                        value={project3}
                        onChange={(e) => setProject3(e.target.value)}
                        placeholder="Ej: Contenido YouTube, Fitness..."
                        className="w-full bg-[#18181B] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-400"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =========================================
              PASO 4: HÁBITOS & RUTINA FÍSICA
             ========================================= */}
          {step === 4 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-500" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    4. Hábitos & Rutina Física
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  ¿Qué hábitos diarios o deportivos querés construir o sostener? (Gimnasio, correr, agua, sueño, etc.)
                </p>
              </div>

              {/* Lista de Presets */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                  Selecciona los que aplican a tu rutina:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {HABIT_PRESETS.map((preset) => {
                    const isSelected = selectedHabits.some((h) => h.name === preset.name);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => toggleHabitPreset(preset)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-rose-950/30 border-rose-500 text-white shadow-sm'
                            : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <span className="text-xs font-bold block truncate">{preset.name}</span>
                          <span className="text-[10px] text-zinc-400">
                            {preset.isSports ? 'Activa módulo FITNESS' : 'Hábito diario'}
                          </span>
                        </div>
                        {isSelected ? (
                          <CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-zinc-700 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Agregar Hábito Personalizado */}
              <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                  ¿Otro hábito personalizado?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customHabitInput}
                    onChange={(e) => setCustomHabitInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomHabit();
                      }
                    }}
                    placeholder="Ej: Estiramientos matutinos, Tomar creatina..."
                    className="flex-1 bg-[#18181B] border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-rose-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomHabit}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar</span>
                  </button>
                </div>
              </div>

              {/* Resumen de hábitos seleccionados */}
              <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800 flex items-center justify-between text-xs">
                <span className="text-zinc-400">Total seleccionados:</span>
                <span className="font-bold text-white font-mono">{selectedHabits.length} hábitos</span>
              </div>
            </div>
          )}

          {/* =========================================
              PASO 5: LECTURA Y PASATIEMPOS
             ========================================= */}
          {step === 5 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    5. Lectura & Pasatiempos
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Lectura activa de libros y actividades de recreación para proteger tu tiempo libre.
                </p>
              </div>

              {/* SECCIÓN 1: SEGUIMIENTO DE LIBROS */}
              <div className="p-4 rounded-2xl bg-[#18181B] border border-zinc-800 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-white block">
                      ¿Querés llevar seguimiento de libros (Módulo READING)?
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Progreso de páginas, biblioteca y registro diario.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWantsReadingTracking(!wantsReadingTracking)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      wantsReadingTracking
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {wantsReadingTracking ? 'SÍ (Activo)' : 'NO'}
                  </button>
                </div>

                {wantsReadingTracking && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-800/80">
                    <div>
                      <span className="text-[10px] font-mono text-zinc-400 mb-1 block">Primer libro a leer:</span>
                      <input
                        type="text"
                        value={initialBookTitle}
                        onChange={(e) => setInitialBookTitle(e.target.value)}
                        placeholder="Título del libro..."
                        className="w-full bg-[#121215] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono text-zinc-400 mb-1 block">Autor (opcional):</span>
                      <input
                        type="text"
                        value={initialBookAuthor}
                        onChange={(e) => setInitialBookAuthor(e.target.value)}
                        placeholder="Autor..."
                        className="w-full bg-[#121215] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* SECCIÓN 2: PASATIEMPOS (HOBBIES) */}
              <div className="space-y-3">
                <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
                  ¿Qué pasatiempos o intereses tenés para tu tiempo libre?
                </label>
                <div className="flex flex-wrap gap-2">
                  {HOBBY_CHIPS.map((chip) => {
                    const active = selectedHobbies.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleHobby(chip)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-600 border-amber-500 text-white font-bold shadow-sm'
                            : 'bg-[#18181B] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5 pt-1">
                  <label className="text-[10px] text-zinc-400 block">
                    Otros pasatiempos (opcional):
                  </label>
                  <input
                    type="text"
                    value={hobbyDetail}
                    onChange={(e) => setHobbyDetail(e.target.value)}
                    placeholder="Ej: Jardinería, paddle con amigos, tocar el piano..."
                    className="w-full bg-[#18181B] border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* =========================================
              PASO 6: RESUMEN DE ARQUITECTURA Y CONFIRMACIÓN
             ========================================= */}
          {step === 6 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#E50914]" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    6. Arquitectura de tu Espacio LifeFlow
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Revisá la configuración resultante antes de armar tu dashboard personalizado.
                </p>
              </div>

              {/* Módulos Activos vs Ocultos */}
              <div className="p-4 rounded-2xl bg-[#18181B] border border-zinc-800 space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Módulos en tu cuenta
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-emerald-950/60 text-emerald-300 border border-emerald-800/50">
                    ✓ HÁBITOS
                  </span>
                  <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-emerald-950/60 text-emerald-300 border border-emerald-800/50">
                    ✓ TAREAS & KANBAN
                  </span>
                  <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-emerald-950/60 text-emerald-300 border border-emerald-800/50">
                    ✓ CALENDARIO
                  </span>

                  {calculatedModules.includes('WORK') && (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-blue-950/60 text-blue-300 border border-blue-800/50">
                      ✓ TRABAJO ({selectedRubro})
                    </span>
                  )}

                  {calculatedModules.includes('PROJECTS') && (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-cyan-950/60 text-cyan-300 border border-cyan-800/50">
                      ✓ PROYECTOS ({[project1, project2, project3].filter(Boolean).length})
                    </span>
                  )}

                  {calculatedModules.includes('FITNESS') && (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-rose-950/60 text-rose-300 border border-rose-800/50">
                      ✓ FITNESS & DEPORTE
                    </span>
                  )}

                  {calculatedModules.includes('READING') && (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-emerald-950/60 text-emerald-300 border border-emerald-800/50">
                      ✓ LECTURA DE LIBROS
                    </span>
                  )}

                  {calculatedModules.includes('HOBBIES') && (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-amber-950/60 text-amber-300 border border-amber-800/50">
                      ✓ PASATIEMPOS
                    </span>
                  )}

                  {/* Estado de Módulo Académico */}
                  {calculatedModules.includes('ACADEMIC') ? (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-purple-950/60 text-purple-300 border border-purple-800/50">
                      ✓ ACADÉMICO ({studyDetail ? `${studyDetail} · ` : ''}{subjects.length} materias)
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold font-mono px-2.5 py-1 rounded-lg bg-zinc-900 text-zinc-500 border border-zinc-800 line-through">
                      ✕ ACADÉMICO (Desactivado / Oculto)
                    </span>
                  )}
                </div>
              </div>

              {/* Resumen de Datos a Inicializar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#18181B] border border-zinc-800 space-y-1.5">
                  <span className="font-bold text-white block">Hábitos a registrar:</span>
                  <p className="text-zinc-400 font-mono text-[11px]">
                    {selectedHabits.length > 0
                      ? selectedHabits.map((h) => h.name).join(', ')
                      : 'Ninguno seleccionado'}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#18181B] border border-zinc-800 space-y-1.5">
                  <span className="font-bold text-white block">Proyectos / Kanban:</span>
                  <p className="text-zinc-400 font-mono text-[11px]">
                    {hasPersonalProjects
                      ? [project1, project2, project3].filter(Boolean).join(', ') || 'General'
                      : 'Solo tareas generales'}
                  </p>
                </div>

                {(isStudent || isStudying || studyDetail.trim().length > 0) && (
                  <div className="p-3.5 rounded-2xl bg-[#18181B] border border-purple-900/40 space-y-1.5">
                    <span className="font-bold text-purple-200 block">Estudios / Cursada:</span>
                    <p className="text-zinc-400 font-mono text-[11px]">
                      {studyDetail ? studyDetail : 'Carrera universitaria'}
                      {subjects.length > 0 ? ` · ${subjects.join(', ')}` : ''}
                    </p>
                  </div>
                )}

                {wantsReadingTracking && initialBookTitle.trim() && (
                  <div className="p-3.5 rounded-2xl bg-[#18181B] border border-emerald-900/40 space-y-1.5">
                    <span className="font-bold text-emerald-200 block">Libro inicial:</span>
                    <p className="text-zinc-400 font-mono text-[11px]">
                      {initialBookTitle} ({initialBookAuthor || 'General'})
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="px-5 py-4 border-t border-[#27272A] bg-[#18181B]/90 flex items-center justify-between gap-3">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => (s - 1) as any)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Atrás</span>
            </button>
          )}

          {/* Opción de empezar con tablero 100% vacío */}
          <button
            onClick={() => handleApply(true)}
            disabled={applying}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
          >
            Empezar con tablero 100% vacío
          </button>

          <div className="ml-auto flex items-center gap-2">
            {step < 6 && (
              <button
                onClick={() => setStep((s) => (s + 1) as any)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white shadow-lg shadow-[#E50914]/25 transition-all cursor-pointer"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {step === 6 && (
              <button
                onClick={() => handleApply(false)}
                disabled={applying}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#E50914] hover:bg-[#b80710] text-white shadow-lg shadow-[#E50914]/30 transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
              >
                {applying ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>Configurando cuenta...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Crear mi espacio de trabajo</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export default WorkspaceSetupWizard;
