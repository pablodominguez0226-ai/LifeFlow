import { Response } from 'express';
import { prisma } from '../db';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import {
  getArgentinaDateString,
  getArgentinaDbDate,
  extractCalendarDateStr,
} from '../utils/date.util';

/**
 * Normaliza el progreso diario de un libro respecto al día actual en Argentina (UTC-3).
 */
export function serializeBookWithArgentinaDailyProgress(book: any, referenceDate: Date = new Date()) {
  if (!book) return null;
  const todayStr = getArgentinaDateString(referenceDate);
  const lastStr = book.lastProgressDate
    ? extractCalendarDateStr(book.lastProgressDate)
    : null;
  const pagesReadToday = lastStr === todayStr ? Number(book.pagesReadToday || 0) : 0;

  return {
    ...book,
    pagesReadToday,
    todayArgentinaDate: todayStr,
  };
}

export class BooksController {
  public static async getBooks(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const books = await prisma.book.findMany({
        where: { userId },
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      });
      const now = new Date();
      return res.json(books.map((b) => serializeBookWithArgentinaDailyProgress(b, now)));
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  public static async createBook(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const userPlan = req.user?.plan;

      const { title, author, totalPages, currentPage, category, dailyTargetMin, status } = req.body;
      if (!title || !author) {
        return res.status(400).json({ error: 'Título y autor son obligatorios' });
      }

      let initialStatus = status || 'QUEUED';
      if (initialStatus === 'READING' && userPlan !== 'PRO') {
        const activeBooksCount = await prisma.book.count({
          where: { status: 'READING', userId },
        });
        if (activeBooksCount >= 1) {
          initialStatus = 'QUEUED';
        }
      }

      const safeTotalPages = Math.max(1, Number(totalPages) || 100);
      const initPages = Math.max(0, Math.min(safeTotalPages, Number(currentPage) || 0));
      const book = await prisma.book.create({
        data: {
          userId,
          title: String(title).trim(),
          author: String(author).trim(),
          totalPages: safeTotalPages,
          currentPage: initPages,
          pagesReadToday: initPages,
          lastProgressDate: initPages > 0 ? getArgentinaDbDate() : null,
          category: category ? String(category).trim() : 'General',
          dailyTargetMin: Math.max(5, Number(dailyTargetMin) || 30),
          status: initialStatus,
        },
      });
      return res.status(201).json(serializeBookWithArgentinaDailyProgress(book));
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async updateBook(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const userPlan = req.user?.plan;
      const id = String(req.params.id);
      const { currentPage, status, totalPages, title, author, dailyTargetMin, category } = req.body;

      const existing = await prisma.book.findFirst({
        where: { id, userId },
      });
      if (!existing) {
        return res.status(404).json({ error: 'Libro no encontrado' });
      }

      if (status === 'READING' && userPlan !== 'PRO') {
        const activeBooks = await prisma.book.findMany({
          where: {
            status: 'READING',
            id: { not: id },
            userId,
          },
        });
        if (activeBooks.length >= 1) {
          return res.status(403).json({
            error: 'El plan FREE solo permite 1 libro activo a la vez. Actualiza a PRO para lectura simultánea ilimitada.',
            code: 'PRO_REQUIRED',
          });
        }
      }

      const dataToUpdate: any = {};
      const effectiveTotalPages =
        totalPages !== undefined ? Math.max(1, Number(totalPages) || existing.totalPages) : existing.totalPages;

      if (totalPages !== undefined) {
        dataToUpdate.totalPages = effectiveTotalPages;
      }

      if (currentPage !== undefined) {
        const nextPage = Math.max(0, Math.min(effectiveTotalPages, Number(currentPage) || 0));
        dataToUpdate.currentPage = nextPage;

        if (nextPage !== existing.currentPage) {
          const now = new Date();
          const todayStr = getArgentinaDateString(now);
          const todayDbDate = getArgentinaDbDate(now);
          const lastStr = existing.lastProgressDate
            ? extractCalendarDateStr(existing.lastProgressDate)
            : null;
          const delta = Math.max(0, nextPage - existing.currentPage);
          const prevToday = lastStr === todayStr ? Number(existing.pagesReadToday || 0) : 0;

          dataToUpdate.pagesReadToday = prevToday + delta;
          dataToUpdate.lastProgressDate = todayDbDate;
        }
      } else if (existing.currentPage > effectiveTotalPages) {
        dataToUpdate.currentPage = effectiveTotalPages;
      }

      if (status !== undefined) dataToUpdate.status = status;
      if (title !== undefined) {
        const trimmedTitle = String(title).trim();
        if (!trimmedTitle) {
          return res.status(400).json({ error: 'El título no puede estar vacío' });
        }
        dataToUpdate.title = trimmedTitle;
      }
      if (author !== undefined) {
        const trimmedAuthor = String(author).trim();
        if (!trimmedAuthor) {
          return res.status(400).json({ error: 'El autor no puede estar vacío' });
        }
        dataToUpdate.author = trimmedAuthor;
      }
      if (dailyTargetMin !== undefined) dataToUpdate.dailyTargetMin = Math.max(5, Number(dailyTargetMin));
      if (category !== undefined) dataToUpdate.category = String(category).trim() || 'General';

      const book = await prisma.book.update({
        where: { id },
        data: dataToUpdate,
      });
      return res.json(serializeBookWithArgentinaDailyProgress(book));
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async startReadingById(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.book.findFirst({ where: { id, userId } });
      if (!existing) {
        return res.status(404).json({ error: 'Libro no encontrado en tu biblioteca' });
      }

      await prisma.book.updateMany({
        where: { userId, status: 'READING' },
        data: { status: 'QUEUED' },
      });

      const activated = await prisma.book.update({
        where: { id },
        data: { status: 'READING' },
      });

      return res.json({ success: true, book: serializeBookWithArgentinaDailyProgress(activated) });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }

  public static async deleteBook(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.userId || req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const id = String(req.params.id);

      const existing = await prisma.book.findFirst({ where: { id, userId } });
      if (!existing) return res.status(404).json({ error: 'Libro no encontrado' });

      await prisma.book.delete({ where: { id } });
      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message });
    }
  }
}
