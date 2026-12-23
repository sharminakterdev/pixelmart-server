
import Review from "../models/Review.js";
import Product from "../models/Product.js";

export const getSellerReviews = async (req, res) => {
  try {
    const sellerId = req.user.id;
    const { productId, rating } = req.query;

    const products = await Product.find({ seller: sellerId }).select("_id");

    const productIds = products.map((product) => product._id);

    const filter = {
      product: { $in: productIds },
    };

   if (productId) {
  filter.product = productIds.find(
    (id) => id.toString() === productId
  );

  if (!filter.product) {
    return res.status(403).json({
      success: false,
      message: "You cannot access reviews for this product",
    });
  }
}

    if (rating) {
      filter.rating = Number(rating);
    }

    const reviews = await Review.find(filter)
      .populate("product", "name thumbnail")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      totalReviews: reviews.length,
      reviews,
    });
  } catch (error) {
    console.error("Seller reviews error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch reviews",
    });
  }
};
