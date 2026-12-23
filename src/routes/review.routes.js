
import express from "express";
import { getSellerReviews } from "../controllers/review.controller.js";
import {
  verifyToken,
  verifySeller,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

router.get(
  "/seller",
  verifyToken,
  verifySeller,
  getSellerReviews
);

export default router;
