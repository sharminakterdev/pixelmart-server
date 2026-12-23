
import express from "express";
import {
  getAdminOverview,
  getPendingProducts,
  approveProduct,
  rejectProduct,
} from "../controllers/admin.controller.js";

import {
  verifyToken,
  verifyAdmin,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

router.get("/overview", verifyToken, verifyAdmin, getAdminOverview);

router.get("/products/pending", verifyToken, verifyAdmin, getPendingProducts);

router.patch("/products/:id/approve", verifyToken, verifyAdmin, approveProduct);

router.patch("/products/:id/reject", verifyToken, verifyAdmin, rejectProduct);

export default router;
