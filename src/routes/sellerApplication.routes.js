
import express from "express";

import { submitSellerApplication } from "../controllers/sellerApplication.controller.js";

import {
  verifyToken,
  verifyBuyer,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Submit Seller Application (Buyer only)
router.post(
  "/",
  verifyToken,
  verifyBuyer,
  submitSellerApplication
);

export default router;
