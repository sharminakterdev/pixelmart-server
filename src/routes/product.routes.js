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
import { uploadProductFile } from "../middlewares/product-upload.middleware.js";

const router = express.Router();

// Public Routes
router.get("/", getAllProducts);
router.get("/featured", getFeaturedProducts);

// Seller Routes
router.post("/", verifyToken, verifySeller, uploadProductFile, createProduct);
router.get("/my-products", verifyToken, verifySeller, getMyProducts);
router.patch("/:id", verifyToken, verifySeller, uploadProductFile, updateProduct);
router.delete("/:id", verifyToken, verifySeller, deleteProduct);

export default router;