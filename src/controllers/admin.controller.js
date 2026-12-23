
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Order from "../models/Order.js";

// ==========================================
// Admin Dashboard Overview
// ==========================================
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

// ==========================================
// Get All Pending Products
// ==========================================
const getPendingProducts = async (req, res) => {
  try {
    const products = await Product.find({ status: "pending" })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      message: "Pending products fetched successfully.",
      data: products,
    });
  } catch (error) {
    console.error("Get pending products error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch pending products.",
    });
  }
};

// ==========================================
// Approve Product
// ==========================================
const approveProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        status: "pending",
      },
      {
        $set: { status: "approved" },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Pending product not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product approved successfully.",
      data: product,
    });
  } catch (error) {
    console.error("Approve product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to approve product.",
    });
  }
};

// ==========================================
// Reject Product
// ==========================================
const rejectProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        status: "pending",
      },
      {
        $set: { status: "rejected" },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Pending product not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product rejected successfully.",
      data: product,
    });
  } catch (error) {
    console.error("Reject product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject product.",
    });
  }
};

// ==========================================
// Exports
// ==========================================
export {
  getAdminOverview,
  getPendingProducts,
  approveProduct,
  rejectProduct,
};
