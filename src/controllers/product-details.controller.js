
import mongoose from "mongoose";
import Product from "../models/Product.js";

// Get Single Approved Product Details
export const getProductDetails = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await Product.findOne({
      _id: id,
      status: "approved",
    }).lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product details fetched successfully.",
      data: product,
    });
  } catch (error) {
    console.error("Get product details error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch product details.",
    });
  }
};
