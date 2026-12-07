import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { requireAuth } from '../middlewares/authMiddleware';

const router = Router();

router.post('/register', AuthController.register);
router.post('/login', AuthController.login);
router.post('/google', AuthController.google);
router.get('/me', requireAuth, AuthController.me);
router.patch('/onboarding', requireAuth, AuthController.completeOnboarding);
router.post('/reset-onboarding', requireAuth, AuthController.resetOnboarding);

export default router;
