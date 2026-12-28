import express from "express";
import { getPublicSellerProfile } from "../controllers/publicSeller.controller.js";

const router = express.Router();

router.get("/:id", getPublicSellerProfile);

export default router;
