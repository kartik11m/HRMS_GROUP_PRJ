import express from 'express';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { grantPointsController, getUserPointTransactions } from '../controller/admin.controller.js';

const router = express.Router();

router.post('/users/:id/points', authMiddleware, grantPointsController);
router.get('/users/:id/points', authMiddleware, (req,res,next)=>req.user.role==='Admin'||String(req.user.id)===req.params.id?next():res.sendStatus(403), getUserPointTransactions);

export default router;
