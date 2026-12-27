import express from "express";
import {
  createOffer,
  getOffers,
  updateOfferStatus,
  downloadOfferLetter
} from "../controller/offer.controller.js";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

// Offer routes
router.post("/", authMiddleware, authorizeRoles('Admin'), createOffer);
router.get("/", authMiddleware, authorizeRoles('Admin'), getOffers);
router.patch("/:id/status", authMiddleware, updateOfferStatus);
router.get("/:id/download", authMiddleware, authorizeRoles("Admin"), downloadOfferLetter);

export default router;
