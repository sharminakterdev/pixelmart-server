
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import { isOptionalHttpUrl } from "../utils/validation.js";

// Buyer Dashboard Overview
export const getBuyerOverview = async (req, res) => {
  try {
    const buyerId = req.user.id;

    const [
      totalPurchases,
      spendingResult,
      totalReviews,
      paidOrders,
      userRecord,
    ] = await Promise.all([
      Order.countDocuments({ buyerId, paymentStatus: "paid" }),

      Order.aggregate([
        { $match: { buyerId, paymentStatus: "paid" } },
        {
          $group: {
            _id: null,
            totalSpent: { $sum: "$totalAmount" },
          },
        },
      ]),

      Review.countDocuments({
        buyer: buyerId,
        isRemoved: false,
      }),

      Order.find({ buyerId, paymentStatus: "paid" })
        .sort({ paidAt: -1 })
        .limit(5)
        .select("items totalAmount paymentStatus orderStatus paidAt")
        .lean(),

      mongoose.connection.db.collection("user").findOne(
        { email: req.user.email },
        { projection: { recentDownloads: 1 } }
      ),
    ]);

    const productIds = [
      ...new Set(
        paidOrders.flatMap((order) =>
          order.items.map((item) => item.productId.toString())
        )
      ),
    ];

    const downloadableProducts = await Product.countDocuments({
      _id: { $in: productIds },
      productFileData: { $exists: true },
      productFileSize: { $gt: 0 },
    });

    return res.status(200).json({
      success: true,
      message: "Buyer overview fetched successfully",
      data: {
        totalPurchases,
        totalSpent: spendingResult[0]?.totalSpent || 0,
        downloadableProducts,
        totalReviews,
        recentPurchases: paidOrders,
        recentDownloads: userRecord?.recentDownloads || [],
      },
    });
  } catch (error) {
    console.error("Buyer overview error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch buyer overview",
    });
  }
};

// Get Buyer Profile
export const getBuyerProfile = async (req, res) => {
  try {
    const usersCollection = mongoose.connection.db.collection("user");

    const user = await usersCollection.findOne(
      { email: req.user.email },
      {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          bio: 1,
          phone: 1,
          role: 1,
        },
      }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Buyer profile not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Buyer profile fetched successfully",
      data: user,
    });
  } catch (error) {
    console.error("Buyer profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch buyer profile",
    });
  }
};

// Update Buyer Profile
export const updateBuyerProfile = async (req, res) => {
  try {
    const { name, bio, phone, image } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Name is required",
      });
    }
    if (image !== undefined && !isOptionalHttpUrl(image)) {
      return res.status(400).json({
        success: false,
        message: "Profile photo must be a valid HTTP or HTTPS URL.",
      });
    }

    const usersCollection = mongoose.connection.db.collection("user");

    const result = await usersCollection.findOneAndUpdate(
      { email: req.user.email },
      {
        $set: {
          name: name.trim(),
          bio: typeof bio === "string" ? bio.trim() : "",
          phone: typeof phone === "string" ? phone.trim() : "",
          ...(image !== undefined ? { image: image.trim() } : {}),
          updatedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        projection: {
          name: 1,
          email: 1,
          image: 1,
          bio: 1,
          phone: 1,
          role: 1,
        },
      }
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Buyer profile not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Buyer profile updated successfully",
      data: result,
    });
  } catch (error) {
    console.error("Buyer profile update error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update buyer profile",
    });
  }
};
