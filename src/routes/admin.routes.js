import express from "express";

import {
  getAdminOverview,
  getAdminProducts,
  getPendingProducts,
  approveProduct,
  rejectProduct,
  archiveProduct,
  deleteAdminProduct,
  getAllUsers,
  updateUserStatus,
  updateUserRole,
  getAdminPayments,
  getAdminProfile,
  updateAdminProfile,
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

import {
  getAllCategories,
  createCategory,
  updateCategory,
} from "../controllers/category.controller.js";

import { verifyToken, verifyAdmin } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(verifyToken, verifyAdmin);

router.get("/overview", getAdminOverview);

router.get("/products", getAdminProducts);
router.get("/products/pending", getPendingProducts);
router.patch("/products/:id/approve", approveProduct);
router.patch("/products/:id/reject", rejectProduct);
router.patch("/products/:id/archive", archiveProduct);
router.delete("/products/:id", deleteAdminProduct);

router.get("/users", getAllUsers);
router.patch("/users/:id/status", updateUserStatus);
router.patch("/users/:id/role", updateUserRole);

router.get("/seller-applications", getSellerApplications);
router.patch("/seller-applications/:id/review", reviewSellerApplication);

router.get("/orders", getAllOrders);

router.get("/payments", getAdminPayments);

router.get("/profile", getAdminProfile);
router.put("/profile", updateAdminProfile);

router.get("/reviews", getAllReviews);
router.patch("/reviews/:id/remove", removeReview);

router.get("/categories", getAllCategories);
router.post("/categories", createCategory);
router.patch("/categories/:id", updateCategory);

export default router;

