
import express from "express";

import { getSellerOverview } from "../controllers/seller.controller.js";

import {
  verifyToken,
  verifySeller,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Seller Dashboard Overview
router.get(
  "/overview",
  verifyToken,
  verifySeller,
  getSellerOverview
);

export default router;
