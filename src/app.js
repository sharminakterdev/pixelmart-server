
import express from "express";
import cors from "cors";
import productRoutes from "./routes/product.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import sellerRoutes from "./routes/seller.routes.js";
import stripe from "./config/stripe.js";
import orderRoutes from "./routes/order.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import sellerProfileRoutes from "./routes/sellerProfile.routes.js";
import sellerApplicationRoutes from "./routes/sellerApplication.routes.js";
import productDetailsRoutes from "./routes/product-details.routes.js";
import productDiscoveryRoutes from "./routes/product-discovery.routes.js";
import buyerRoutes from "./routes/buyer.routes.js";
import publicSellerRoutes from "./routes/publicSeller.routes.js";
import aiChatRoutes from "./routes/ai-chat.routes.js";
import {
  verifyToken,
  verifyAdmin,
  verifySeller,
  verifyBuyer,
} from "./middlewares/auth.middleware.js";

const app = express();
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

// Middleware
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin is not allowed by CORS."));
    },
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  })
);

app.use(express.json());

// Product Routes
app.use("/api/products", productRoutes);
// Admin Routes
app.use("/api/admin", adminRoutes);
// Seller Routes
app.use("/api/seller", sellerRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/seller/profile", sellerProfileRoutes);
// Seller Application Routes
app.use("/api/seller-applications", sellerApplicationRoutes);
app.use("/api/product-details", productDetailsRoutes);
app.use("/api/product-discovery", productDiscoveryRoutes);
app.use("/api/ai", aiChatRoutes);
app.use("/api/buyer", buyerRoutes);
app.use("/api/sellers", publicSellerRoutes);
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
// Stripe Connection Test
app.get("/api/test/stripe", async (req, res) => {
  try {
    const account = await stripe.accounts.retrieve();

    res.status(200).json({
      success: true,
      message: "Stripe connected successfully!",
      accountId: account.id,
    });
  } catch (error) {
    console.error("Stripe connection error:", error.message);

    res.status(500).json({
      success: false,
      message: "Stripe connection failed.",
    });
  }
});
// Home Route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PixelMart API is running successfully!",
  });
});

export default app;
