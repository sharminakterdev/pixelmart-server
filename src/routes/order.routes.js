
import express from "express";

import {
  createCheckoutSession,
  confirmCheckoutSession,
  cancelCheckoutSession,
  getSellerOrders,
  getBuyerOrders,
  downloadBuyerProduct,
} from "../controllers/Order.controller.js";

import {
  verifyToken,
  verifySeller,
  verifyBuyer,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

router.post("/checkout", verifyToken, verifyBuyer, createCheckoutSession);
router.post("/confirm", verifyToken, verifyBuyer, confirmCheckoutSession);
router.post("/cancel", verifyToken, verifyBuyer, cancelCheckoutSession);

// Get logged-in seller's orders
router.get(
  "/seller",
  verifyToken,
  verifySeller,
  getSellerOrders
);

// Get logged-in buyer's orders
router.get(
  "/buyer",
  verifyToken,
  verifyBuyer,
  getBuyerOrders
);

router.get(
  "/:orderId/download/:productId",
  verifyToken,
  verifyBuyer,
  downloadBuyerProduct
);

export default router;

