
import express from "express";

import {
  getAdminOverview,
  getPendingProducts,
  approveProduct,
  rejectProduct,
  getAllUsers,
  updateUserStatus,
} from "../controllers/admin.controller.js";

import {
  verifyToken,
  verifyAdmin,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Admin dashboard
router.get("/overview", verifyToken, verifyAdmin, getAdminOverview);

// Product management
router.get("/products/pending", verifyToken, verifyAdmin, getPendingProducts);
router.patch("/products/:id/approve", verifyToken, verifyAdmin, approveProduct);
router.patch("/products/:id/reject", verifyToken, verifyAdmin, rejectProduct);

// User management
router.get("/users", verifyToken, verifyAdmin, getAllUsers);
router.patch("/users/:id/status", verifyToken, verifyAdmin, updateUserStatus);

export default router;
