
import express from "express";
import cors from "cors";
import productRoutes from "./routes/product.routes.js";

import {
  verifyToken,
  verifyAdmin,
  verifySeller,
  verifyBuyer,
} from "./middlewares/auth.middleware.js";

const app = express();

// Middleware
app.use(
  cors({
    origin: "http://localhost:3000",
    credentials: true,
  })
);

app.use(express.json());

// Product Routes
app.use("/api/products", productRoutes);

// General Protected Route
app.get("/api/test/protected", verifyToken, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authentication successful!",
    user: req.user,
  });
});

// Admin Test Route
app.get(
  "/api/test/admin",
  verifyToken,
  verifyAdmin,
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin access granted!",
      user: req.user,
    });
  }
);

// Seller Test Route
app.get(
  "/api/test/seller",
  verifyToken,
  verifySeller,
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Seller access granted!",
      user: req.user,
    });
  }
);

// Buyer Test Route
app.get(
  "/api/test/buyer",
  verifyToken,
  verifyBuyer,
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Buyer access granted!",
      user: req.user,
    });
  }
);

// Home Route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PixelMart API is running successfully!",
  });
});

export default app;
