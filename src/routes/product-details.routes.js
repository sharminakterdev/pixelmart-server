import express from "express";
import { getProductDetails } from "../controllers/product-details.controller.js";

const router = express.Router();

router.get("/:id", getProductDetails);

export default router;