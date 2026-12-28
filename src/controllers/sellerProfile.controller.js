import mongoose from "mongoose";
import Product from "../models/Product.js";
import { isOptionalHttpUrl } from "../utils/validation.js";

// Get Seller Profile

export const getSellerProfile = async (req, res) => {
   
  try {
    const users = mongoose.connection.db.collection("user");

    const seller = await users.findOne(
      { email: req.user.email, role: "seller" },
      {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          bio: 1,
          phone: 1,
        },
      }
    );

    if (!seller) {
      return res.status(404).json({
        success: false,
        message: "Seller not found",
      });
    }

    const products = await Product.find({
      seller: req.user.id,
      status: "approved",
    }).select("name price thumbnail rating");

    res.status(200).json({
      success: true,
      data: { ...seller, products },
    });
  } catch (error) {
    console.error("Get seller profile:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch profile",
    });
  }
};

// Update Seller Profile
export const updateSellerProfile = async (req, res) => {
  try {
    const { name, image, bio, phone } = req.body;

    if (image !== undefined && !isOptionalHttpUrl(image)) {
      return res.status(400).json({
        success: false,
        message: "Profile photo must be a valid HTTP or HTTPS URL.",
      });
    }

    const updates = {};
    if (name !== undefined) updates.name = String(name).trim();
    if (image !== undefined) updates.image = image.trim();
    if (bio !== undefined) updates.bio = String(bio).trim();
    if (phone !== undefined) updates.phone = String(phone).trim();

    const users = mongoose.connection.db.collection("user");

   const result = await users.updateOne(
  { email: req.user.email, role: "seller" },
  { $set: { ...updates, updatedAt: new Date() } }
);

    if (!result.matchedCount) {
      return res.status(404).json({
        success: false,
        message: "Seller not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
    });
  } catch (error) {
    console.error("Update seller profile:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update profile",
    });
  }
};