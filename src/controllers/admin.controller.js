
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
// Get All Users
// ==========================================
const getAllUsers = async (req, res) => {
  try {
    const usersCollection = mongoose.connection.db.collection("user");

    const users = await usersCollection
      .find(
        {},
        {
          projection: {
            _id: 1,
            name: 1,
            email: 1,
            role: 1,
            status: 1,
            image: 1,
            createdAt: 1,
          },
        }
      )
      .sort({ createdAt: -1 })
      .toArray();

    return res.status(200).json({
      success: true,
      message: "Users fetched successfully.",
      data: users,
    });
  } catch (error) {
    console.error("Get all users error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch users.",
    });
  }
};

// ==========================================
// Update User Account Status
// ==========================================
const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status.",
      });
    }

    const usersCollection = mongoose.connection.db.collection("user");

    const user = await usersCollection.findOne({
      _id: new mongoose.Types.ObjectId(id),
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (
      user.id === req.user.id ||
      user._id.toString() === req.user.id
    ) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own account status.",
      });
    }

    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { status } }
    );

    return res.status(200).json({
      success: true,
      message: `User account ${status} successfully.`,
      data: {
        id: user._id,
        status,
      },
    });
  } catch (error) {
    console.error("Update user status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user status.",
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
  getAllUsers,
  updateUserStatus,
};
