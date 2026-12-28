
import express from "express";
import {
  getMarketplaceHighlights,
  discoverProducts,
  recommendProducts,
} from "../controllers/product-discovery.controller.js";
import { getActiveCategories } from "../controllers/category.controller.js";

const router = express.Router();

router.get("/categories", getActiveCategories);
router.get("/home-highlights", getMarketplaceHighlights);
router.get("/", discoverProducts);
router.post("/recommendations", recommendProducts);

export default router;
