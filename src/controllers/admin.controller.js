
import mongoose from "mongoose";
import Product from "../models/Product.js";

const getAdminOverview = async (req, res) => {
  try {
    const users = mongoose.connection.db.collection("user");

    const [
      totalUsers,
      totalSellers,
      totalBuyers,
      totalProducts,
      pendingProducts,
    ] = await Promise.all([
      users.countDocuments(),
      users.countDocuments({ role: "seller" }),
      users.countDocuments({ role: "buyer" }),
      Product.countDocuments(),
      Product.countDocuments({ status: "pending" }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Admin overview fetched successfully",
      data: {
        totalUsers,
        totalSellers,
        totalBuyers,
        totalProducts,
        pendingProducts,
      },
    });
  } catch (error) {
    console.error("Admin overview error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin overview",
      error: error.message,
    });
  }
};

export { getAdminOverview };

