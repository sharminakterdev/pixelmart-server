
import express from "express";
import { getSellerOrders } from "../controllers/Order.controller.js";
import {
  verifyToken,
  verifySeller,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Get logged-in seller's orders
router.get(
  "/seller",
  verifyToken,
  verifySeller,
  getSellerOrders
);

export default router;
