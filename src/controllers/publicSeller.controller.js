import mongoose from "mongoose";
import Product from "../models/Product.js";

export const getPublicSellerProfile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid seller ID.",
      });
    }

    const sellerId = new mongoose.Types.ObjectId(id);
    const users = mongoose.connection.db.collection("user");
    const seller = await users.findOne(
      {
        _id: sellerId,
        role: "seller",
        status: { $ne: "suspended" },
      },
      { projection: { name: 1, image: 1, bio: 1 } }
    );

    if (!seller) {
      return res.status(404).json({
        success: false,
        message: "Seller not found.",
      });
    }

    const products = await Product.find({
      seller: sellerId.toString(),
      status: "approved",
    })
      .select("name category price discountPrice thumbnail rating totalSales createdAt")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        seller: {
          _id: sellerId.toString(),
          name: seller.name,
          image: seller.image,
          bio: seller.bio,
        },
        products,
      },
    });
  } catch (error) {
    console.error("Get public seller profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch seller profile.",
    });
  }
};
