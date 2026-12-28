
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import { isOptionalHttpUrl } from "../utils/validation.js";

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

    // Monthly paid-order revenue + user registration counts, plus the product
    // category split — all computed in MongoDB so the dashboard never pulls
    // raw collections into the client.
    const [monthlyRevenue, monthlyRegistrations, categoryDistribution] =
      await Promise.all([
        Order.aggregate([
          { $match: { paymentStatus: "paid", paidAt: { $ne: null } } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
              revenue: { $sum: "$totalAmount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 12 },
        ]),
        users
          .aggregate([
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
            { $limit: 12 },
          ])
          .toArray(),
        Product.aggregate([
          { $match: { status: "approved" } },
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 8 },
        ]),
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
        totalOrders,
        grossRevenue,
        monthlyRevenue,
        monthlyRegistrations,
        categoryDistribution,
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

const getAdminProducts = async (req, res) => {
  try {
    const products = await Product.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "user",
          let: { sellerId: "$seller" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toString: "$_id" }, "$$sellerId"] },
              },
            },
            { $project: { _id: 0, name: 1, email: 1 } },
          ],
          as: "sellerProfile",
        },
      },
      {
        $addFields: {
          sellerProfile: { $ifNull: [{ $arrayElemAt: ["$sellerProfile", 0] }, null] },
        },
      },
      {
        $project: {
          productFile: 0,
          productFileData: 0,
          productFileName: 0,
          productFileMimeType: 0,
          productFileKey: 0,
          productFileSize: 0,
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      message: "Products fetched successfully.",
      data: products,
    });
  } catch (error) {
    console.error("Get admin products error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch products.",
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
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: "A rejection reason is required.",
      });
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        status: "pending",
      },
      {
        $set: { status: "rejected", rejectionReason: reason },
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

const archiveProduct = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const product = await Product.findByIdAndUpdate(
      id,
      { $set: { status: "archived" } },
      { new: true, runValidators: true }
    );
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    return res.status(200).json({ success: true, message: "Product archived.", data: product });
  } catch (error) {
    console.error("Archive product error:", error);
    return res.status(500).json({ success: false, message: "Failed to archive product." });
  }
};

const deleteAdminProduct = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    return res.status(200).json({ success: true, message: "Product deleted." });
  } catch (error) {
    console.error("Delete admin product error:", error);
    return res.status(500).json({ success: false, message: "Failed to delete product." });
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

    if (user.role === "admin" && status === "suspended") {
      const activeAdmins = await usersCollection.countDocuments({
        role: "admin",
        status: { $ne: "suspended" },
      });
      if (activeAdmins <= 1) {
        return res.status(409).json({
          success: false,
          message: "The only active admin account cannot be suspended.",
        });
      }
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

const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    if (!["admin", "seller", "buyer"].includes(role)) {
      return res.status(400).json({ success: false, message: "Role must be admin, seller, or buyer." });
    }

    const usersCollection = mongoose.connection.db.collection("user");
    const user = await usersCollection.findOne({
      _id: new mongoose.Types.ObjectId(id),
    });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (
      user.role === "admin" &&
      user.status !== "suspended" &&
      role !== "admin"
    ) {
      const activeAdmins = await usersCollection.countDocuments({
        role: "admin",
        status: { $ne: "suspended" },
      });
      if (activeAdmins <= 1) {
        return res.status(409).json({
          success: false,
          message: "The only active admin account cannot be demoted.",
        });
      }
    }

    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { role, updatedAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      message: "User role updated.",
      data: { id: user._id, role },
    });
  } catch (error) {
    console.error("Update user role error:", error);
    return res.status(500).json({ success: false, message: "Failed to update user role." });
  }
};

// ==========================================
// Admin: Payment Management
// Reads verified payment records from the existing Order collection.
// Only non-sensitive gateway fields are projected — no card data is stored
// or returned by this endpoint.
// ==========================================
const getAdminPayments = async (req, res) => {
  try {
    const { search = "", status = "" } = req.query;

    const match = {};

    if (status && status !== "all") {
      if (!["pending", "paid", "failed", "refunded"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment status.",
        });
      }
      match.paymentStatus = status;
    }

    const trimmedSearch = typeof search === "string" ? search.trim() : "";
    if (trimmedSearch) {
      const regex = new RegExp(
        trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );
      match.$or = [
        { stripePaymentIntentId: regex },
        { stripeSessionId: regex },
      ];
    }

    const payments = await Order.aggregate([
      { $match: match },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "user",
          let: { buyerId: "$buyerId" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toString: "$_id" }, "$$buyerId"] },
              },
            },
            { $project: { _id: 0, name: 1, email: 1, image: 1 } },
          ],
          as: "buyerProfile",
        },
      },
      {
        $project: {
          stripeSessionId: 1,
          stripePaymentIntentId: 1,
          paymentGateway: 1,
          paymentStatus: 1,
          orderStatus: 1,
          totalAmount: 1,
          paidAt: 1,
          createdAt: 1,
          itemCount: { $size: { $ifNull: ["$items", []] } },
          buyerId: 1,
          buyerProfile: { $arrayElemAt: ["$buyerProfile", 0] },
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      message: "Payments fetched successfully.",
      data: payments,
    });
  } catch (error) {
    console.error("Get admin payments error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payments.",
    });
  }
};

// ==========================================
// Admin Profile
// The dashboard profile screen shares one client component across roles, so
// the admin needs GET/PUT /profile as well. Only non-privileged fields are
// readable and writable here — role and status are never accepted from the
// request body.
// ==========================================
const PROFILE_PROJECTION = {
  name: 1,
  email: 1,
  image: 1,
  bio: 1,
  phone: 1,
  role: 1,
};

const getAdminProfile = async (req, res) => {
  try {
    const usersCollection = mongoose.connection.db.collection("user");

    const user = await usersCollection.findOne(
      { email: req.user.email },
      { projection: PROFILE_PROJECTION }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile fetched successfully.",
      data: user,
    });
  } catch (error) {
    console.error("Get admin profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch profile.",
    });
  }
};

const updateAdminProfile = async (req, res) => {
  try {
    const { name, bio, phone, image } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Name is required.",
      });
    }
    if (image !== undefined && !isOptionalHttpUrl(image)) {
      return res.status(400).json({
        success: false,
        message: "Profile photo must be a valid HTTP or HTTPS URL.",
      });
    }

    const usersCollection = mongoose.connection.db.collection("user");

    const user = await usersCollection.findOneAndUpdate(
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
      { returnDocument: "after", projection: PROFILE_PROJECTION }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: user,
    });
  } catch (error) {
    console.error("Update admin profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update profile.",
    });
  }
};

// ==========================================
// Exports
// ==========================================
export {
  getAdminOverview,
  getAdminProducts,
  getPendingProducts,
  approveProduct,
  rejectProduct,
  archiveProduct,
  deleteAdminProduct,
  getAllUsers,
  updateUserStatus,
  updateUserRole,
  getAdminPayments,
  getAdminProfile,
  updateAdminProfile,
};
