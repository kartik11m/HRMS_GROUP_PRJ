import express from "express";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware.js";
import {
    getCourses, addCourse, assignCourse, completeCourse,
    addSkill, getSkills, addCertification, getCertifications
} from "../controller/lms.controller.js";

const router = express.Router();
const ownRecord=(req,res,next)=>{
 const employee=req.method==='GET'?req.params.employee_id:req.body?.employee_id
 if(req.user.role==='Admin'||String(req.user.id)===String(employee))return next()
 res.sendStatus(403)
}

// Courses
router.get("/courses", authMiddleware, getCourses);
router.post("/courses", authMiddleware, authorizeRoles('Admin'), addCourse);
router.post("/assignments", authMiddleware, authorizeRoles('Admin'), assignCourse);
router.put("/assignments/:assignment_id/complete", authMiddleware, completeCourse);

// Skills
router.post("/skills", authMiddleware, ownRecord, addSkill);
router.get("/skills/:employee_id", authMiddleware, ownRecord, getSkills);

// Certifications
router.post("/certifications", authMiddleware, ownRecord, addCertification);
router.get("/certifications/:employee_id", authMiddleware, ownRecord, getCertifications);

export default router;

