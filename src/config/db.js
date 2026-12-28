import mongoose from "mongoose";
import Category from "../models/Category.js";
import Product from "../models/Product.js";

const DEFAULT_CATEGORIES = [
  "Templates",
  "Graphics",
  "E-books",
  "Software",
  "Other",
];

const ensureDefaultCategories = async () => {
  const [categoryCount, legacyCategories] = await Promise.all([
    Category.countDocuments(),
    Product.distinct("category"),
  ]);

  if (categoryCount > 0) return;

  const names = [...new Set([
    ...DEFAULT_CATEGORIES,
    ...(Array.isArray(legacyCategories)
      ? legacyCategories
          .filter((name) => typeof name === "string")
          .map((name) => name.trim())
          .filter(Boolean)
      : []),
  ])];

  await Category.insertMany(
    names.map((name) => ({ name, isActive: true })),
    { ordered: false }
  );

  console.log(`Seeded ${names.length} default product categories`);
};

const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing from environment variables");
    }

    console.log("Connecting to MongoDB...");

    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully!");
    console.log("Database:", mongoose.connection.name);
    console.log("Connection State:", mongoose.connection.readyState);
    await ensureDefaultCategories();
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

export default connectDB;