
import Product from "../models/Product.js";
import Order from "../models/Order.js";

export const getSellerOverview = async (req, res) => {
  try {
    const sellerId = req.user.id;

    const [
      totalProducts,
      approvedProducts,
      pendingProducts,
      rejectedProducts,
      productSales,
      earningsResult,
      ratingResult,
      monthlySales,
      bestSellingProducts,
    ] = await Promise.all([
      Product.countDocuments({ seller: sellerId }),

      Product.countDocuments({
        seller: sellerId,
        status: "approved",
      }),

      Product.countDocuments({
        seller: sellerId,
        status: "pending",
      }),

      Product.countDocuments({
        seller: sellerId,
        status: "rejected",
      }),

      Product.aggregate([
        { $match: { seller: sellerId } },
        {
          $group: {
            _id: null,
            totalSales: { $sum: "$totalSales" },
          },
        },
      ]),

      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        { $unwind: "$items" },
        { $match: { "items.sellerId": sellerId } },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$items.price" },
          },
        },
      ]),

      Product.aggregate([
        {
          $match: {
            seller: sellerId,
            status: "approved",
          },
        },
        {
          $group: {
            _id: null,
            averageRating: { $avg: "$rating" },
          },
        },
      ]),

      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        { $unwind: "$items" },
        { $match: { "items.sellerId": sellerId } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$paidAt",
              },
            },
            totalSales: { $sum: 1 },
            earnings: { $sum: "$items.price" },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      Product.find({ seller: sellerId })
        .sort({ totalSales: -1 })
        .limit(5)
        .select("name price thumbnail status totalSales rating")
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Seller overview fetched successfully",
      data: {
        totalProducts,
        approvedProducts,
        pendingProducts,
        rejectedProducts,
        totalSales: productSales[0]?.totalSales || 0,
        estimatedEarnings: earningsResult[0]?.totalEarnings || 0,
        averageRating: Number(
          (ratingResult[0]?.averageRating || 0).toFixed(2)
        ),
        monthlySales,
        bestSellingProducts,
      },
    });
  } catch (error) {
    console.error("Seller overview error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch seller overview",
    });
  }
};
