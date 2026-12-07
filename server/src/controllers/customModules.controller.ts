import { Response } from 'express';
import { prisma } from '../db';
import { AuthenticatedRequest } from '../middlewares/authMiddleware';
import { Role } from '@prisma/client';

export class CustomModulesController {
  // GET /api/custom-modules - List all custom modules for the user
  static async listModules(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const modules = await prisma.customModule.findMany({
        where: { userId },
        include: {
          _count: {
            select: { items: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      return res.json(modules);
    } catch (err: any) {
      console.error('[listModules] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al listar módulos' });
    }
  }

  // POST /api/custom-modules - Create a custom module
  static async createModule(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const { name, icon, color, schemaJson } = req.body;
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'El nombre del módulo es obligatorio' });
      }

      // Validar schemaJson
      let normalizedSchema = '[]';
      if (typeof schemaJson === 'string') {
        try {
          const parsed = JSON.parse(schemaJson);
          if (!Array.isArray(parsed)) {
            return res.status(400).json({ error: 'schemaJson debe ser un array JSON' });
          }
          normalizedSchema = schemaJson;
        } catch {
          return res.status(400).json({ error: 'schemaJson inválido' });
        }
      } else if (Array.isArray(schemaJson)) {
        normalizedSchema = JSON.stringify(schemaJson);
      }

      const newModule = await prisma.customModule.create({
        data: {
          userId,
          name: name.trim(),
          icon: icon || 'folder',
          color: color || '#3b82f6',
          schemaJson: normalizedSchema,
        },
        include: {
          _count: {
            select: { items: true },
          },
        },
      });

      return res.status(201).json(newModule);
    } catch (err: any) {
      console.error('[createModule] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al crear módulo' });
    }
  }

  // GET /api/custom-modules/:id - Get module details + items
  static async getModule(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const { id } = req.params;

      const module = await prisma.customModule.findFirst({
        where: { id: String(id), userId },
        include: {
          items: {
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!module) {
        return res.status(404).json({ error: 'Módulo no encontrado' });
      }

      return res.json(module);
    } catch (err: any) {
      console.error('[getModule] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al obtener módulo' });
    }
  }

  // PATCH /api/custom-modules/:id - Update module
  static async updateModule(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const { id } = req.params;

      const existing = await prisma.customModule.findFirst({
        where: { id: String(id), userId },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Módulo no encontrado' });
      }

      const { name, icon, color, schemaJson } = req.body;
      const updateData: any = {};

      if (name && typeof name === 'string' && name.trim()) {
        updateData.name = name.trim();
      }
      if (icon && typeof icon === 'string') {
        updateData.icon = icon.trim();
      }
      if (color && typeof color === 'string') {
        updateData.color = color.trim();
      }
      if (schemaJson !== undefined) {
        if (typeof schemaJson === 'string') {
          try {
            const parsed = JSON.parse(schemaJson);
            if (!Array.isArray(parsed)) {
              return res.status(400).json({ error: 'schemaJson debe ser un array' });
            }
            updateData.schemaJson = schemaJson;
          } catch {
            return res.status(400).json({ error: 'schemaJson inválido' });
          }
        } else if (Array.isArray(schemaJson)) {
          updateData.schemaJson = JSON.stringify(schemaJson);
        }
      }

      const updated = await prisma.customModule.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          _count: {
            select: { items: true },
          },
        },
      });

      return res.json(updated);
    } catch (err: any) {
      console.error('[updateModule] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al actualizar módulo' });
    }
  }

  // DELETE /api/custom-modules/:id - Delete module
  static async deleteModule(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const { id } = req.params;

      const existing = await prisma.customModule.findFirst({
        where: { id: String(id), userId },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Módulo no encontrado' });
      }

      await prisma.customModule.delete({
        where: { id: existing.id },
      });

      return res.json({ success: true, message: 'Módulo eliminado correctamente' });
    } catch (err: any) {
      console.error('[deleteModule] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al eliminar módulo' });
    }
  }

  // POST /api/custom-modules/:id/items - Add item to custom module
  static async addItem(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const { id } = req.params;

      const module = await prisma.customModule.findFirst({
        where: { id: String(id), userId },
      });

      if (!module) {
        return res.status(404).json({ error: 'Módulo no encontrado' });
      }

      const { dataJson, dueDate } = req.body;
      let normalizedData = '{}';

      if (typeof dataJson === 'string') {
        try {
          JSON.parse(dataJson);
          normalizedData = dataJson;
        } catch {
          return res.status(400).json({ error: 'dataJson inválido' });
        }
      } else if (typeof dataJson === 'object' && dataJson !== null) {
        normalizedData = JSON.stringify(dataJson);
      }

      let parsedDueDate: Date | null = null;
      if (dueDate) {
        const d = new Date(dueDate);
        if (!isNaN(d.getTime())) {
          parsedDueDate = d;
        }
      }

      const item = await prisma.customModuleItem.create({
        data: {
          moduleId: module.id,
          userId,
          dataJson: normalizedData,
          dueDate: parsedDueDate,
        },
      });

      return res.status(201).json(item);
    } catch (err: any) {
      console.error('[addItem] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al agregar elemento' });
    }
  }

  // PATCH /api/custom-modules/:id/items/:itemId - Update item
  static async updateItem(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const { id, itemId } = req.params;

      const item = await prisma.customModuleItem.findFirst({
        where: { id: String(itemId), moduleId: String(id), userId },
      });

      if (!item) {
        return res.status(404).json({ error: 'Elemento no encontrado' });
      }

      const { dataJson, dueDate } = req.body;
      const updateData: any = {};

      if (dataJson !== undefined) {
        if (typeof dataJson === 'string') {
          try {
            JSON.parse(dataJson);
            updateData.dataJson = dataJson;
          } catch {
            return res.status(400).json({ error: 'dataJson inválido' });
          }
        } else if (typeof dataJson === 'object' && dataJson !== null) {
          updateData.dataJson = JSON.stringify(dataJson);
        }
      }

      if (dueDate !== undefined) {
        if (dueDate === null || dueDate === '') {
          updateData.dueDate = null;
        } else {
          const d = new Date(dueDate);
          if (!isNaN(d.getTime())) {
            updateData.dueDate = d;
          }
        }
      }

      const updated = await prisma.customModuleItem.update({
        where: { id: item.id },
        data: updateData,
      });

      return res.json(updated);
    } catch (err: any) {
      console.error('[updateItem] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al actualizar elemento' });
    }
  }

  // DELETE /api/custom-modules/:id/items/:itemId - Delete item
  static async deleteItem(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });
      const { id, itemId } = req.params;

      const item = await prisma.customModuleItem.findFirst({
        where: { id: String(itemId), moduleId: String(id), userId },
      });

      if (!item) {
        return res.status(404).json({ error: 'Elemento no encontrado' });
      }

      await prisma.customModuleItem.delete({
        where: { id: item.id },
      });

      return res.json({ success: true, message: 'Elemento eliminado correctamente' });
    } catch (err: any) {
      console.error('[deleteItem] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al eliminar elemento' });
    }
  }

  // POST /api/module-requests - User submits a request for a module or feature
  static async createRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const { title, description } = req.body;
      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'El título de la solicitud es obligatorio' });
      }
      if (!description || typeof description !== 'string' || !description.trim()) {
        return res.status(400).json({ error: 'La descripción de la solicitud es obligatoria' });
      }

      const request = await prisma.moduleRequest.create({
        data: {
          userId,
          title: title.trim(),
          description: description.trim(),
          status: 'PENDING',
        },
      });

      return res.status(201).json(request);
    } catch (err: any) {
      console.error('[createRequest] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al enviar solicitud' });
    }
  }

  // GET /api/module-requests/my - List requests for the current user
  static async getMyRequests(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'No autenticado' });

      const requests = await prisma.moduleRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });

      return res.json(requests);
    } catch (err: any) {
      console.error('[getMyRequests] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al obtener solicitudes' });
    }
  }

  // GET /api/admin/module-requests - List all requests for admin
  static async getAdminRequests(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.user?.role !== Role.ADMIN) {
        return res.status(403).json({ error: 'Acceso denegado: Se requiere rol ADMIN' });
      }

      const requests = await prisma.moduleRequest.findMany({
        include: {
          user: {
            select: { id: true, name: true, email: true, plan: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json(requests);
    } catch (err: any) {
      console.error('[getAdminRequests] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al obtener solicitudes' });
    }
  }

  // PATCH /api/admin/module-requests/:id - Admin updates status or reply
  static async updateAdminRequest(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.user?.role !== Role.ADMIN) {
        return res.status(403).json({ error: 'Acceso denegado: Se requiere rol ADMIN' });
      }

      const { id } = req.params;
      const { status, adminReply } = req.body;

      const existing = await prisma.moduleRequest.findUnique({
        where: { id: String(id) },
      });

      if (!existing) {
        return res.status(404).json({ error: 'Solicitud no encontrada' });
      }

      const updateData: any = {};
      if (status) {
        const validStatuses = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: 'Estado inválido' });
        }
        updateData.status = status;
      }
      if (adminReply !== undefined) {
        updateData.adminReply = adminReply ? String(adminReply).trim() : null;
      }

      const updated = await prisma.moduleRequest.update({
        where: { id: String(id) },
        data: updateData,
        include: {
          user: {
            select: { id: true, name: true, email: true, plan: true },
          },
        },
      });

      return res.json(updated);
    } catch (err: any) {
      console.error('[updateAdminRequest] Error:', err);
      return res.status(500).json({ error: err.message || 'Error al actualizar solicitud' });
    }
  }
}
