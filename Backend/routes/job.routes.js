import { authenticate,authorizeRoles } from "../middleware/auth.middleware.js";
import express from "express";
import {
  addJob,
  fetchJobs,
  deleteJob
} from "../controller/job.controller.js";

const router = express.Router();

// Job routes

// Create a new job
router.post("/", authenticate, authorizeRoles("Admin"), addJob);

// Get all jobs
router.get("/", authenticate, fetchJobs);

// Delete job by ID
router.delete("/:id", authenticate, authorizeRoles("Admin"), deleteJob);

export default router;
