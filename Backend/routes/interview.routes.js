import express from "express";
import {
  scheduleInterview,
  getInterviews
} from "../controller/interview.controller.js";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

// Interview routes
router.post("/", authMiddleware, authorizeRoles('Admin'), scheduleInterview);
router.get("/", authMiddleware, authorizeRoles('Admin'), getInterviews);

export default router;
