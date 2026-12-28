import {promotions} from './milestones.js'
import express from 'express';
import * as PromotionController from '../controller/promotion.controller.js';
import { authMiddleware, authorizeRoles } from '../middleware/auth.middleware.js';

const router = express.Router();
promotions(router)

router.get('/', authMiddleware, authorizeRoles('Admin'), PromotionController.listPromotions);
router.get('/:id', authMiddleware, authorizeRoles('Admin'), PromotionController.getPromotion);
router.post('/', authMiddleware, PromotionController.createPromotion); // admin only enforced in controller
router.post('/:id/apply', authMiddleware, PromotionController.applyPromotion);
router.get('/:id/applications', authMiddleware, PromotionController.listApplications); // admin only
router.patch('/:id/applications/:appId', authMiddleware, PromotionController.updateApplicationStatus); // admin only
router.get('/me/applications', authMiddleware, authorizeRoles('Admin'), PromotionController.userApplications);

export default router;
