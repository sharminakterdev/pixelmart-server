import express from "express";
import {
  getSellerReviews,
  getBuyerReviews,
  createBuyerReview,
  updateBuyerReview,
  deleteBuyerReview,
} from "../controllers/review.controller.js";

import {
  verifyToken,
  verifySeller,
  verifyBuyer,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

router.post("/:productId", verifyToken, verifyBuyer, createBuyerReview);
router.get("/seller", verifyToken, verifySeller, getSellerReviews);

router.get("/buyer", verifyToken, verifyBuyer, getBuyerReviews);
router.patch("/:id", verifyToken, verifyBuyer, updateBuyerReview);
router.delete("/:id", verifyToken, verifyBuyer, deleteBuyerReview);

export default router;