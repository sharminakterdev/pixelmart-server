
import express from "express";
import { chat } from "../controllers/ai-chat.controller.js";
import { createRateLimiter } from "../middlewares/rate-limit.middleware.js";

const router = express.Router();

// Chat calls are expensive: a separate, stricter budget than the
// recommendation endpoint (10 requests per minute per IP).
const chatLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  message: "Too many AI chat requests. Please wait a moment and try again.",
});

router.post("/chat", chatLimiter, chat);

export default router;
