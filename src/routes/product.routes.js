
import express from "express";

import { getFeaturedProducts } from "../controllers/product.controller.js";

const router = express.Router();

// GET Featured Products
router.get("/featured", getFeaturedProducts);

export default router;
