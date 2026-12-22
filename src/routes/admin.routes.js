import express from "express";
import { getAdminOverview } from "../controllers/admin.controller.js";
import {
  verifyToken,
  verifyAdmin,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

console.log("ADMIN ROUTES FILE LOADED");

// Temporary test route
router.get("/ping", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Admin routes are working!",
  });
});

// Admin Dashboard Overview
router.get(
  "/overview",
  verifyToken,
  verifyAdmin,
  getAdminOverview
);

export default router;