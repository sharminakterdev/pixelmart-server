
import Product from "../models/Product.js";

// Get Featured Approved Products
const getFeaturedProducts = async (req, res) => {
  try {
    const products = await Product.find({
      status: "approved",
    })
      .sort({ totalSales: -1, createdAt: -1 })
      .limit(6)
      .populate("seller", "name");

    res.status(200).json({
      success: true,
      message: "Featured products fetched successfully",
      data: products,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch featured products",
      error: error.message,
    });
  }
};

export { getFeaturedProducts };
