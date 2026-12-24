
import express from "express";
import {
  discoverProducts,
} from "../controllers/product-discovery.controller.js";

const router = express.Router();

router.get("/", discoverProducts);

export default router;
