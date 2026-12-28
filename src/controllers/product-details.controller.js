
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

    const [product] = await Product.aggregate([
      {
        $match: {
          _id: new mongoose.Types.ObjectId(id),
          status: "approved",
        },
      },
      {
        $lookup: {
          from: "user",
          let: { sellerId: "$seller" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: [{ $toString: "$_id" }, "$$sellerId"],
                },
              },
            },
            { $project: { _id: 1, name: 1, image: 1, bio: 1 } },
          ],
          as: "sellerProfile",
        },
      },
      {
        $addFields: {
          sellerProfile: {
            $ifNull: [{ $arrayElemAt: ["$sellerProfile", 0] }, null],
          },
        },
      },
      {
        $lookup: {
          from: "reviews",
          let: { productId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$product", "$$productId"] },
                    { $ne: ["$isRemoved", true] },
                  ],
                },
              },
            },
            { $sort: { createdAt: -1 } },
            {
              $lookup: {
                from: "user",
                let: { buyerId: "$buyer" },
                pipeline: [
                  {
                    $match: {
                      $expr: {
                        $eq: [{ $toString: "$_id" }, "$$buyerId"],
                      },
                    },
                  },
                  { $project: { _id: 0, name: 1, image: 1 } },
                ],
                as: "buyerProfile",
              },
            },
            {
              $addFields: {
                buyerProfile: {
                  $ifNull: [{ $arrayElemAt: ["$buyerProfile", 0] }, null],
                },
              },
            },
            {
              $project: {
                buyer: 0,
                isRemoved: 0,
                moderationReason: 0,
                moderatedAt: 0,
              },
            },
          ],
          as: "reviews",
        },
      },
      {
        $addFields: {
          reviewCount: { $size: "$reviews" },
          averageRating: {
            $cond: [
              { $gt: [{ $size: "$reviews" }, 0] },
              { $avg: "$reviews.rating" },
              null,
            ],
          },
        },
      },
      {
        $addFields: {
          effectivePrice: {
            $cond: [
              {
                $and: [
                  { $ne: ["$discountPrice", null] },
                  { $lt: ["$discountPrice", "$price"] },
                ],
              },
              "$discountPrice",
              "$price",
            ],
          },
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
