import express from "express";
import multer from "multer";
import fs from 'node:fs';
import path from "path";
import { applyJob, getApplications, updateStatus } from "../controller/application.controller.js";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

// simple storage for application uploads (store in same uploads folder)
const uploadDir = path.resolve(process.env.PRIVATE_DIR||'.private','resumes');
fs.mkdirSync(uploadDir,{recursive:true});
const storage = multer.diskStorage({
	destination: (req, file, cb) => cb(null, uploadDir),
	filename: (req, file, cb) => {
		const ts = Date.now();
		const safe = file.originalname.replace(/[^a-zA-Z0-9\.\-\_]/g, '_');
		cb(null, `${ts}_${safe}`);
	}
});
const upload = multer({ storage,limits:{fileSize:8*1024*1024} });

// Job application routes
// Accept multipart form with `resume` file field
router.post("/jobs/:id/apply", authMiddleware, upload.single('resume'), applyJob);
router.get("/applications", authMiddleware, authorizeRoles('Admin'), getApplications);
router.patch("/applications/:id/status", authMiddleware, updateStatus);

export default router;
