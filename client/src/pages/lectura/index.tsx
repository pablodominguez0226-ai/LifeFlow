import React, { useState, useEffect } from 'react';
import { api } from '../../api/client';
import {
  BookOpen,
  Plus,
  CheckCircle2,
  Clock,
  Bookmark,
  TrendingUp,
  X,
  RefreshCw,
  Library,
  ArrowRight,
  Pencil,
  Trash2,
  AlertCircle,
  Check,
} from 'lucide-react';

interface BookOverviewItem {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  pagesReadToday?: number;
  status: string;
  category: string;
  dailyTargetMin: number;
  createdAt?: string;
  updatedAt?: string;
}

interface BooksOverviewResponse {
  currentBook: BookOverviewItem | null;
  queuedBooks: BookOverviewItem[];
  finishedBooks?: BookOverviewItem[];
}

export const LecturaPage: React.FC = () => {
  const [data, setData] = useState<BooksOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Modal "+ Registrar Páginas"
  const [isRegisterPagesOpen, setIsRegisterPagesOpen] = useState(false);
  const [newPageValue, setNewPageValue] = useState<number>(0);
  const [savingProgress, setSavingProgress] = useState(false);

  // Modal "+ Agregar Libro"
  const [isAddBookOpen, setIsAddBookOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newTotalPages, setNewTotalPages] = useState<number>(300);
  const [newCategory, setNewCategory] = useState('Desarrollo Personal & Negocios');
  const [newDailyTarget, setNewDailyTarget] = useState<number>(30);
  const [addingBook, setAddingBook] = useState(false);

  // Modal "Editar Libro"
  const [editingBook, setEditingBook] = useState<BookOverviewItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editTotalPages, setEditTotalPages] = useState<number>(300);
  const [editCurrentPage, setEditCurrentPage] = useState<number>(0);
  const [editCategory, setEditCategory] = useState('');
  const [editDailyTarget, setEditDailyTarget] = useState<number>(30);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirmación inline de eliminación de libro
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(null);
  const [deletingBookId, setDeletingBookId] = useState<string | null>(null);

  const loadData = async (showLoadingSpinner = true) => {
    try {
      if (showLoadingSpinner) setLoading(true);
      else setSyncing(true);
      const res = await api.getBooksOverview();
      setData(res);
      if (res.currentBook) {
        setNewPageValue(res.currentBook.currentPage);
      }
    } catch (err) {
      console.error('Error cargando visión de lectura:', err);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenEditBook = (book: BookOverviewItem) => {
    setEditingBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author);
    setEditTotalPages(book.totalPages);
    setEditCurrentPage(book.currentPage);
    setEditCategory(book.category || 'General');
    setEditDailyTarget(book.dailyTargetMin || 30);
    setEditError(null);
  };

  const handleSaveBookEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;
    if (!editTitle.trim() || !editAuthor.trim()) {
      setEditError('Título y autor son obligatorios.');
      return;
    }

    const safeTotal = Math.max(1, Number(editTotalPages) || 1);
    const safeCurrent = Math.max(0, Math.min(safeTotal, Number(editCurrentPage) || 0));

    try {
      setSavingEdit(true);
      setEditError(null);
      await api.updateBook(editingBook.id, {
        title: editTitle.trim(),
        author: editAuthor.trim(),
        totalPages: safeTotal,
        currentPage: safeCurrent,
        category: editCategory.trim() || 'General',
        dailyTargetMin: Math.max(5, Number(editDailyTarget) || 30),
      });
      setEditingBook(null);
      await loadData(false);
    } catch (err: any) {
      setEditError(err.message || 'No se pudo actualizar el libro.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteBook = async (bookId: string) => {
    try {
      setDeletingBookId(bookId);
      await api.deleteBook(bookId);
      setConfirmDeleteBookId(null);
      await loadData(false);
    } catch (err) {
      console.error('Error al eliminar libro:', err);
    } finally {
      setDeletingBookId(null);
    }
  };

  // Handler: "+ Registrar Páginas"
  const handleSavePages = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.currentBook) return;

    const bookId = data.currentBook.id;
    const clampedPage = Math.min(data.currentBook.totalPages, Math.max(0, Number(newPageValue) || 0));

    const prevData = { ...data };
    setData({
      ...data,
      currentBook: {
        ...data.currentBook,
        currentPage: clampedPage,
      },
    });
    setIsRegisterPagesOpen(false);

    try {
      setSavingProgress(true);
      const updated = await api.updateBookStatusOrPages(bookId, { currentPage: clampedPage });
      if (updated) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                currentBook: updated,
              }
            : prev
        );
      }
      await loadData(false);
    } catch (err) {
      console.error('Error guardando progreso de páginas:', err);
      setData(prevData);
    } finally {
      setSavingProgress(false);
    }
  };

  const handleStartReading = async (book: BookOverviewItem) => {
    try {
      await api.startReadingBook(book.id);
      await loadData(false);
    } catch (err) {
      console.error('Error al activar libro:', err);
    }
  };

  // Handler: "Terminar Lectura"
  const handleFinishReading = async () => {
    if (!data?.currentBook) return;
    const confirmFinish = window.confirm(
      `¿Marcar "${data.currentBook.title}" como terminado?`
    );
    if (!confirmFinish) return;

    const prevData = { ...data };
    const finishedBook = { ...data.currentBook, status: 'FINISHED' };

    const nextBook = data.queuedBooks[0] || null;
    const remainingQueued = data.queuedBooks.slice(1);

    setData({
      ...data,
      currentBook: nextBook ? { ...nextBook, status: 'READING' } : null,
      queuedBooks: remainingQueued,
    });

    try {
      await api.updateBookStatusOrPages(finishedBook.id, { status: 'FINISHED' });
      if (nextBook) {
        await api.updateBookStatusOrPages(nextBook.id, { status: 'READING' });
      }
      await loadData(false);
    } catch (err) {
      console.error('Error finalizando libro:', err);
      setData(prevData);
    }
  };

  // Handler: "+ Agregar Libro"
  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newAuthor.trim()) return;

    setAddingBook(true);
    const tempId = `temp-${Date.now()}`;
    const newBookItem: BookOverviewItem = {
      id: tempId,
      title: newTitle.trim(),
      author: newAuthor.trim(),
      totalPages: Number(newTotalPages) || 200,
      currentPage: 0,
      status: 'QUEUED',
      category: newCategory.trim() || 'General',
      dailyTargetMin: Number(newDailyTarget) || 30,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const prevQueued = data?.queuedBooks || [];
    if (data) {
      setData({
        ...data,
        queuedBooks: [...data.queuedBooks, newBookItem],
      });
    }

    setIsAddBookOpen(false);
    setNewTitle('');
    setNewAuthor('');
    setNewTotalPages(300);

    try {
      await api.createBookQueued({
        title: newBookItem.title,
        author: newBookItem.author,
        totalPages: newBookItem.totalPages,
        category: newBookItem.category,
        dailyTargetMin: newBookItem.dailyTargetMin,
        status: 'QUEUED',
      });
      await loadData(false);
    } catch (err) {
      console.error('Error al agregar libro:', err);
      if (data) {
        setData({
          ...data,
          queuedBooks: prevQueued,
        });
      }
    } finally {
      setAddingBook(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-zinc-400">
        <RefreshCw className="w-7 h-7 animate-spin text-purple-500" />
        <p className="text-sm font-medium">Cargando biblioteca y lecturas en curso...</p>
      </div>
    );
  }

  const currentBook = data?.currentBook;
  const queuedBooks = data?.queuedBooks || [];
  const finishedBooks = data?.finishedBooks || [];

  const progressPercent = currentBook && currentBook.totalPages > 0
    ? Math.round((currentBook.currentPage / currentBook.totalPages) * 100)
    : 0;

  return (
    <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-fade-in text-white">
      {/* Header View Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#27272A]/80">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Hábito & Biblioteca de Lectura
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
              UTC-3 Argentina
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Tracking diario de páginas leídas, metas de foco y biblioteca de próximos libros.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadData(false)}
          disabled={syncing}
          className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#121215] border border-[#27272A] hover:border-zinc-600 text-xs font-medium text-zinc-300 hover:text-white transition-all shadow-sm cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-purple-400' : 'text-zinc-400'}`} />
          <span>{syncing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      </div>

      {/* 1. SECCIÓN: LEYENDO ACTUALMENTE */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-purple-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-300">
            Leyendo Actualmente
          </h2>
        </div>

        {currentBook ? (
          <div className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 sm:p-8 shadow-lg relative overflow-hidden group hover:border-zinc-700 transition-all">
            <div className="absolute top-0 right-0 w-80 h-80 bg-purple-600/5 rounded-full blur-3xl -z-0 pointer-events-none" />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              {/* Left Column: Book Details */}
              <div className="space-y-3 max-w-2xl min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-500/10 text-purple-300 border border-purple-500/25">
                    {currentBook.category || 'Lectura Principal'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{currentBook.dailyTargetMin || 30} min diarios</span>
                  </span>
                  {(currentBook.pagesReadToday ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-500/10 text-sky-300 border border-sky-500/25 font-mono">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Hoy: +{currentBook.pagesReadToday} págs</span>
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight break-words">
                    {currentBook.title}
                  </h3>
                  <p className="text-sm sm:text-base font-medium text-zinc-400 mt-1">
                    {currentBook.author}
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-zinc-300 font-semibold">
                      {`${currentBook.currentPage} / ${currentBook.totalPages} páginas`}
                    </span>
                    <span className="font-extrabold text-purple-400">
                      {`${progressPercent}%`}
                    </span>
                  </div>

                  <div className="w-full bg-[#18181B] rounded-full h-3 overflow-hidden border border-zinc-800 p-0.5">
                    <div
                      className="bg-gradient-to-r from-purple-600 via-indigo-500 to-emerald-400 h-full rounded-full transition-all duration-500 shadow-sm"
                      style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Botones de Acción */}
              <div className="flex flex-col gap-3 shrink-0 lg:min-w-[220px]">
                <button
                  type="button"
                  onClick={() => {
                    setNewPageValue(currentBook.currentPage);
                    setIsRegisterPagesOpen(true);
                  }}
                  className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-bold transition-all shadow-md cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>+ Registrar Páginas</span>
                </button>

                <button
                  type="button"
                  onClick={handleFinishReading}
                  className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] hover:border-zinc-600 text-zinc-300 hover:text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Terminar Lectura</span>
                </button>

                {/* Editar / Eliminar libro activo */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEditBook(currentBook)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] hover:border-zinc-600 text-xs font-semibold text-zinc-300 hover:text-white transition-all cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteBookId(
                        confirmDeleteBookId === currentBook.id ? null : currentBook.id
                      )
                    }
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#18181B] hover:bg-red-950/40 border border-[#27272A] hover:border-red-700/60 text-xs font-semibold text-zinc-400 hover:text-red-300 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>

                {confirmDeleteBookId === currentBook.id && (
                  <div className="p-3 rounded-xl bg-red-950/30 border border-red-800/50 space-y-2 text-xs">
                    <p className="text-red-200 font-semibold">¿Eliminar "{currentBook.title}"?</p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBookId(null)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmDeleteBook(currentBook.id)}
                        disabled={deletingBookId === currentBook.id}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
                      >
                        {deletingBookId === currentBook.id ? 'Eliminando...' : 'Confirmar'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#121215] border border-dashed border-[#27272A] rounded-2xl p-8 text-center space-y-3">
            <BookOpen className="w-8 h-8 mx-auto text-zinc-600" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-300">No hay ningún libro en lectura activa</p>
              <p className="text-xs text-zinc-500">Agrega un libro para comenzar a llevar el registro de tus páginas diarias.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddBookOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>+ Agregar mi primer libro</span>
            </button>
          </div>
        )}
      </section>

      {/* 2. SECCIÓN: PRÓXIMOS LIBROS */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Library className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-300">
              Próximos Libros
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-zinc-800 text-zinc-400 border border-zinc-700">
              {queuedBooks.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsAddBookOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold transition-all shadow-sm self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Agregar Libro</span>
          </button>
        </div>

        {queuedBooks.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {queuedBooks.map((book) => {
              const isConfirming = confirmDeleteBookId === book.id;
              return (
                <div
                  key={book.id}
                  className="bg-[#121215] border border-[#27272A] rounded-2xl p-5 flex flex-col justify-between space-y-4 hover:border-zinc-700 transition-all group"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-zinc-800/80 text-zinc-400 border border-zinc-700 truncate">
                        {book.category || 'General'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] text-zinc-500 font-mono mr-1">
                          {book.currentPage}/{book.totalPages} págs
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenEditBook(book)}
                          title="Editar libro"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBookId(isConfirming ? null : book.id)}
                          title="Eliminar libro"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-base font-bold text-white group-hover:text-purple-300 transition-colors leading-snug break-words">
                        {book.title}
                      </h4>
                      <p className="text-xs text-zinc-400 mt-0.5">{book.author}</p>
                    </div>
                  </div>

                  {isConfirming ? (
                    <div className="p-3 rounded-xl bg-red-950/30 border border-red-800/50 space-y-2 text-xs">
                      <p className="text-red-200 font-semibold">¿Eliminar "{book.title}"?</p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBookId(null)}
                          className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDeleteBook(book.id)}
                          disabled={deletingBookId === book.id}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
                        >
                          {deletingBookId === book.id ? 'Eliminando...' : 'Eliminar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#27272A]/60 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <Clock className="w-3.5 h-3.5 text-zinc-500" />
                        <span>{book.dailyTargetMin || 30} min diarios</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartReading(book)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-400 hover:text-purple-300 transition-colors cursor-pointer"
                      >
                        <span>Empezar a leer</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#121215] border border-dashed border-[#27272A] rounded-2xl p-8 text-center space-y-3">
            <Bookmark className="w-8 h-8 mx-auto text-zinc-600" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-zinc-300">No hay libros en la lista de espera</p>
              <p className="text-xs text-zinc-500">
                Usa el botón "+ Agregar Libro" para planificar tus próximas lecturas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddBookOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>+ Agregar Libro</span>
            </button>
          </div>
        )}
      </section>

      {/* 3. SECCIÓN: LIBROS TERMINADOS (si hay) */}
      {finishedBooks.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-300">
              Lecturas Terminadas ({finishedBooks.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {finishedBooks.map((book) => {
              const isConfirming = confirmDeleteBookId === book.id;
              return (
                <div
                  key={book.id}
                  className="bg-[#121215] border border-[#27272A] rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-white truncate">{book.title}</h4>
                      <p className="text-xs text-zinc-400 truncate">{book.author}</p>
                      <p className="text-[11px] font-mono text-emerald-400 mt-1">
                        {book.totalPages} págs completadas
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditBook(book)}
                        title="Editar libro"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBookId(isConfirming ? null : book.id)}
                        title="Eliminar libro"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isConfirming && (
                    <div className="p-2.5 rounded-xl bg-red-950/30 border border-red-800/50 flex items-center justify-between gap-2 text-xs">
                      <span className="text-red-200 font-semibold">¿Eliminar?</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBookId(null)}
                          className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDeleteBook(book.id)}
                          disabled={deletingBookId === book.id}
                          className="px-2 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                        >
                          Sí
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* MODAL: Registrar Páginas */}
      {isRegisterPagesOpen && currentBook && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121215] border border-[#27272A] rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Registrar Páginas
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterPagesOpen(false)}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePages} className="space-y-4">
              <div>
                <p className="text-xs text-zinc-400">
                  Libro: <strong className="text-white">{currentBook.title}</strong>
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Página actual: {currentBook.currentPage} / {currentBook.totalPages}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">
                  Página alcanzada hoy
                </label>
                <input
                  type="number"
                  min={0}
                  max={currentBook.totalPages}
                  value={newPageValue}
                  onChange={(e) => setNewPageValue(Number(e.target.value))}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-sm text-white font-mono outline-none transition-colors"
                  placeholder="Ej: 150"
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center gap-2 pt-1 flex-wrap">
                {[10, 20, 30].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() =>
                      setNewPageValue((prev) =>
                        Math.min(currentBook.totalPages, prev + inc)
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#18181B] hover:bg-zinc-800 border border-zinc-700 text-xs font-mono text-zinc-300 hover:text-white transition-all cursor-pointer"
                  >
                    +{inc} págs
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setIsRegisterPagesOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProgress}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  {savingProgress ? 'Guardando...' : 'Guardar Progreso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Agregar Próximo Libro */}
      {isAddBookOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121215] border border-[#27272A] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <div className="flex items-center gap-2">
                <Library className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Agregar Próximo Libro
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddBookOpen(false)}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddBook} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">
                  Título del Libro *
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white outline-none transition-colors"
                  placeholder="Ej: Clean Code"
                  autoFocus
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">
                  Autor *
                </label>
                <input
                  type="text"
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white outline-none transition-colors"
                  placeholder="Ej: Robert C. Martin"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-300">
                    Total de Páginas *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newTotalPages}
                    onChange={(e) => setNewTotalPages(Number(e.target.value))}
                    className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white font-mono outline-none transition-colors"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-300">
                    Meta Diaria (minutos)
                  </label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={newDailyTarget}
                    onChange={(e) => setNewDailyTarget(Number(e.target.value))}
                    className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white font-mono outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">
                  Categoría
                </label>
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white outline-none transition-colors"
                  placeholder="Ej: Arquitectura de Software, Negocios, Filosofía"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setIsAddBookOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={addingBook}
                  className="px-5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  {addingBook ? 'Guardando...' : 'Agregar a la Lista'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Editar Libro */}
      {editingBook && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingBook(null)}
        >
          <div
            className="bg-[#121215] border border-[#27272A] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Editar Libro
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-xs text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveBookEdit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Título *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Autor *</label>
                <input
                  type="text"
                  required
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-300">Páginas Totales *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editTotalPages}
                    onChange={(e) => setEditTotalPages(Number(e.target.value))}
                    className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-300">Página Actual</label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(1, editTotalPages)}
                    value={editCurrentPage}
                    onChange={(e) => setEditCurrentPage(Number(e.target.value))}
                    className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-300">Meta (min/día)</label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={editDailyTarget}
                    onChange={(e) => setEditDailyTarget(Number(e.target.value))}
                    className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-300">Categoría</label>
                <input
                  type="text"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full bg-[#18181B] border border-zinc-700 focus:border-purple-500 rounded-xl px-4 py-2.5 text-xs text-white outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setEditingBook(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>{savingEdit ? 'Guardando...' : 'Guardar Cambios'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LecturaPage;
