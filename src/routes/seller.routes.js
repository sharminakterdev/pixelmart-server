import express from "express";

import {
  getSellerOverview,
  getSellerEarnings,
  getSellerSales,
} from "../controllers/seller.controller.js";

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

// Seller Earnings
router.get(
  "/earnings",
  verifyToken,
  verifySeller,
  getSellerEarnings
);

// Seller Sales
router.get(
  "/sales",
  verifyToken,
  verifySeller,
  getSellerSales
);

export default router;