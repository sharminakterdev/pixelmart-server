import express from "express";
import {
  getSellerProfile,
  updateSellerProfile,
} from "../controllers/sellerProfile.controller.js";

import {
  verifyToken,
  verifySeller,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

router.get("/", verifyToken, verifySeller, getSellerProfile);
router.put("/", verifyToken, verifySeller, updateSellerProfile);

export default router;