import express from "express";
import { 
  createMeetingController, 
  getMeetingsController,
  updateMeetingController, // New Import
  deleteMeetingController  // New Import
} from "../controller/meeting.controller.js";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/", authMiddleware, authorizeRoles('Admin'), createMeetingController);
router.get("/", authMiddleware, getMeetingsController);

router.put("/:id", authMiddleware, authorizeRoles('Admin'), updateMeetingController);


router.delete("/:id", authMiddleware, authorizeRoles('Admin'), deleteMeetingController);

export default router;