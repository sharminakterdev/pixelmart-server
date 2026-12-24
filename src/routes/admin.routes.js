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
  getSellerApplications,
  reviewSellerApplication,
} from "../controllers/sellerApplication.controller.js";

import {
  getAllReviews,
  removeReview,
} from "../controllers/review.controller.js";

import { getAllOrders } from "../controllers/Order.controller.js";
import { verifyToken, verifyAdmin } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(verifyToken, verifyAdmin);

router.get("/overview", getAdminOverview);

router.get("/products/pending", getPendingProducts);
router.patch("/products/:id/approve", approveProduct);
router.patch("/products/:id/reject", rejectProduct);

router.get("/users", getAllUsers);
router.patch("/users/:id/status", updateUserStatus);

router.get("/seller-applications", getSellerApplications);
router.patch("/seller-applications/:id/review", reviewSellerApplication);

router.get("/orders", getAllOrders);

router.get("/reviews", getAllReviews);
router.patch("/reviews/:id/remove", removeReview);

export default router;

