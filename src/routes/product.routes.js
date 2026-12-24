import express from "express";

import {
  getFeaturedProducts,
  getAllProducts,
  createProduct,
  getMyProducts,
  updateProduct,
  deleteProduct,
} from "../controllers/product.controller.js";

import {
  verifyToken,
  verifySeller,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Public Routes
router.get("/", getAllProducts);
router.get("/featured", getFeaturedProducts);

// Seller Routes
router.post("/", verifyToken, verifySeller, createProduct);
router.get("/my-products", verifyToken, verifySeller, getMyProducts);
router.patch("/:id", verifyToken, verifySeller, updateProduct);
router.delete("/:id", verifyToken, verifySeller, deleteProduct);

export default router;