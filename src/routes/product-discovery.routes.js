
import express from "express";
import {
  getMarketplaceHighlights,
  discoverProducts,
  recommendProducts,
} from "../controllers/product-discovery.controller.js";
import { getActiveCategories } from "../controllers/category.controller.js";
import { createRateLimiter } from "../middlewares/rate-limit.middleware.js";

const router = express.Router();

// AI calls are expensive: allow a small burst per IP, then back off.
const recommendationsLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  message:
    "Too many AI recommendation requests. Please wait a moment and try again.",
});

router.get("/categories", getActiveCategories);
router.get("/home-highlights", getMarketplaceHighlights);
router.get("/", discoverProducts);
router.post("/recommendations", recommendationsLimiter, recommendProducts);

export default router;
