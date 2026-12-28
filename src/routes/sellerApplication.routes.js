
import express from "express";

import {
  submitSellerApplication,
  getMySellerApplication,
} from "../controllers/sellerApplication.controller.js";

import {
  verifyToken,
  verifyBuyer,
} from "../middlewares/auth.middleware.js";

const router = express.Router();

// Submit Seller Application (Buyer only)
router.post(
  "/",
  verifyToken,
  verifyBuyer,
  submitSellerApplication
);

// Current applicant's own application status.
// verifyToken only (not verifyBuyer): an approved applicant has already
// become a seller and must still be able to read their status.
router.get(
  "/mine",
  verifyToken,
  getMySellerApplication
);

export default router;
