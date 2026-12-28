
import Product from "../models/Product.js";
import Order from "../models/Order.js";

// ========================================
// Seller Dashboard Overview
// ========================================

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
        {
          $match: {
            paymentStatus: "paid",
            paidAt: { $ne: null },
          },
        },
        { $unwind: "$items" },
        {
          $match: {
            "items.sellerId": sellerId,
          },
        },
        {
          $group: {
            _id: null,
            totalEarnings: {
              $sum: {
                $multiply: [
                  "$items.price",
                  { $ifNull: ["$items.quantity", 1] },
                  0.9,
                ],
              },
            },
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
          $lookup: {
            from: "reviews",
            localField: "_id",
            foreignField: "product",
            as: "reviews",
          },
        },
        { $unwind: "$reviews" },
        { $match: { "reviews.isRemoved": { $ne: true } } },
        {
          $group: {
            _id: null,
            averageRating: { $avg: "$reviews.rating" },
          },
        },
      ]),

      Order.aggregate([
        {
          $match: {
            paymentStatus: "paid",
            paidAt: { $ne: null },
          },
        },
        { $unwind: "$items" },
        {
          $match: {
            "items.sellerId": sellerId,
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$paidAt",
              },
            },
            totalSales: {
              $sum: { $ifNull: ["$items.quantity", 1] },
            },
            earnings: {
              $sum: {
                $multiply: [
                  "$items.price",
                  { $ifNull: ["$items.quantity", 1] },
                  0.9,
                ],
              },
            },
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
        estimatedEarnings:
          earningsResult[0]?.totalEarnings || 0,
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

// ========================================
// Seller Earnings
// ========================================

export const getSellerEarnings = async (req, res) => {
  try {
    const sellerId = req.user.id;
    const COMMISSION_RATE = 0.10;

    // Fetch only this seller's verified paid order items
    const paidOrders = await Order.aggregate([
      {
        $match: {
          paymentStatus: "paid",
          paidAt: { $ne: null },
        },
      },
      {
        $unwind: "$items",
      },
      {
        $match: {
          "items.sellerId": sellerId,
        },
      },
      {
        $addFields: {
          quantity: {
            $ifNull: ["$items.quantity", 1],
          },
        },
      },
      {
        $addFields: {
          grossSale: {
            $multiply: [
              "$items.price",
              "$quantity",
            ],
          },
        },
      },
      {
        $project: {
          _id: 0,
          orderId: "$_id",
          productId: "$items.productId",
          productName: "$items.name",
          purchaseDate: "$paidAt",
          quantity: 1,
          grossSale: 1,
          platformCommission: {
            $multiply: [
              "$grossSale",
              COMMISSION_RATE,
            ],
          },
          netEarnings: {
            $multiply: [
              "$grossSale",
              1 - COMMISSION_RATE,
            ],
          },
        },
      },
      {
        $sort: {
          purchaseDate: -1,
        },
      },
    ]);

    // Calculate total earnings
    const totals = paidOrders.reduce(
      (acc, order) => ({
        grossSales:
          acc.grossSales + order.grossSale,

        platformCommission:
          acc.platformCommission +
          order.platformCommission,

        netEarnings:
          acc.netEarnings + order.netEarnings,
      }),
      {
        grossSales: 0,
        platformCommission: 0,
        netEarnings: 0,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Seller earnings fetched successfully",
      data: {
        ...totals,
        commissionRate: 10,
        totalSales: paidOrders.length,
        earningsHistory: paidOrders,
      },
    });
  } catch (error) {
    console.error("Seller earnings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch seller earnings",
    });
  }
};

export const getSellerSales = async (req, res) => {
  try {
    const sellerId = req.user.id;
    const COMMISSION_RATE = 0.10;

    const sales = await Order.aggregate([
      {
        $match: {
          paymentStatus: "paid",
          paidAt: { $ne: null },
        },
      },
      {
        $unwind: "$items",
      },
      {
        $match: {
          "items.sellerId": sellerId,
        },
      },
      {
        $addFields: {
          quantity: {
            $ifNull: ["$items.quantity", 1],
          },
        },
      },
      {
        $addFields: {
          grossSale: {
            $multiply: [
              "$items.price",
              "$quantity",
            ],
          },
        },
      },
      {
        $project: {
          _id: 0,
          orderId: "$_id",
          productId: "$items.productId",
          productName: "$items.name",
          purchaseDate: "$paidAt",
          quantity: 1,
          grossSale: 1,
          commission: {
            $multiply: [
              "$grossSale",
              COMMISSION_RATE,
            ],
          },
          netEarnings: {
            $multiply: [
              "$grossSale",
              1 - COMMISSION_RATE,
            ],
          },
        },
      },
      {
        $sort: {
          purchaseDate: -1,
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      message: "Seller sales fetched successfully",
      data: {
        totalSales: sales.length,
        totalGrossSales: sales.reduce(
          (total, sale) => total + sale.grossSale,
          0
        ),
        totalCommission: sales.reduce(
          (total, sale) => total + sale.commission,
          0
        ),
        totalNetEarnings: sales.reduce(
          (total, sale) => total + sale.netEarnings,
          0
        ),
        sales,
      },
    });
  } catch (error) {
    console.error("Seller sales error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch seller sales",
    });
  }
};
