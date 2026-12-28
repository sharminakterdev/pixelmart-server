
import express from "express";

import {
  getBuyerOverview,
  getBuyerProfile,
  updateBuyerProfile,
} from "../controllers/buyer.controller.js";

import {
  verifyToken,
  verifyBuyer,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Buyer Dashboard Overview
router.get(
  "/overview",
  verifyToken,
  verifyBuyer,
  getBuyerOverview
);

// Buyer Profile
router.get(
  "/profile",
  verifyToken,
  verifyBuyer,
  getBuyerProfile
);

// Update Buyer Profile
router.put(
  "/profile",
  verifyToken,
  verifyBuyer,
  updateBuyerProfile
);

export default router;
