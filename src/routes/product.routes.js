
import express from "express";

import {
  getFeaturedProducts,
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

// Public: Get Featured Products
router.get("/featured", getFeaturedProducts);

// Seller: Create Product
router.post("/", verifyToken, verifySeller, createProduct);

// Seller: Get Own Products
router.get("/my-products", verifyToken, verifySeller, getMyProducts);

// Seller: Update Own Product
router.patch("/:id", verifyToken, verifySeller, updateProduct);

// Seller: Delete Own Product
router.delete("/:id", verifyToken, verifySeller, deleteProduct);

export default router;
