

import mongoose from "mongoose";
import Product from "../models/Product.js";
import Order from "../models/Order.js";

const getAdminOverview = async (req, res) => {
  try {
    const users = mongoose.connection.db.collection("user");

    const [
      totalUsers,
      totalSellers,
      totalBuyers,
      totalProducts,
      pendingProducts,
      totalOrders,
      revenueResult,
    ] = await Promise.all([
      users.countDocuments(),
      users.countDocuments({ role: "seller" }),
      users.countDocuments({ role: "buyer" }),
      Product.countDocuments(),
      Product.countDocuments({ status: "pending" }),
      Order.countDocuments(),
      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$totalAmount" },
          },
        },
      ]),
    ]);

    const grossRevenue = revenueResult[0]?.totalRevenue || 0;

    return res.status(200).json({
      success: true,
      message: "Admin overview fetched successfully",
      data: {
        totalUsers,
        totalSellers,
        totalBuyers,
        totalProducts,
        pendingProducts,
        totalOrders,
        grossRevenue,
      },
    });
  } catch (error) {
    console.error("Admin overview error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin overview",
    });
  }
};

export { getAdminOverview };
