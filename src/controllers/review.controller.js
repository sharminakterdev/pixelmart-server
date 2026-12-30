
import Review from "../models/Review.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import mongoose from "mongoose";

const validateReviewInput = (rating, comment) => {
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return { error: "Rating must be a whole number from 1 to 5." };
  }

  if (typeof comment !== "string" || !comment.trim() || comment.trim().length > 2000) {
    return { error: "Comment must be between 1 and 2000 characters." };
  }

  return { rating: numericRating, comment: comment.trim() };
};

const hasPaidPurchase = async (buyerId, productId) =>
  Order.exists({
    buyerId,
    paymentStatus: "paid",
    "items.productId": new mongoose.Types.ObjectId(productId),
  });

export const createBuyerReview = async (req, res) => {
  try {
    const { productId } = req.params;
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ success: false, message: "Invalid product ID." });
    }

    const product = await Product.findOne({ _id: productId, status: "approved" })
      .select("seller")
      .lean();
    if (!product) {
      return res.status(404).json({ success: false, message: "Approved product not found." });
    }

    // DIAGNOSTIC: Log actual values and types
    console.log("DIAG review - product.seller:", product.seller, "type:", typeof product.seller);
    console.log("DIAG review - req.user.id:", req.user.id, "type:", typeof req.user.id);
    console.log("DIAG review - product._id:", product._id, "type:", product._id ? product._id.constructor.name : "null");
    console.log("DIAG review - mongoose Types.ObjectId:", mongoose.Types.ObjectId);
    console.log("DIAG review - product._id instanceof ObjectId:", product._id instanceof mongoose.Types.ObjectId);

    // Use String() comparison to handle ID format differences between
    // product.seller (stored as STRING) and req.user.id (from Better Auth session)
    if (String(product.seller) === String(req.user.id)) {
      return res.status(403).json({ success: false, message: "Sellers cannot review their own products." });
    }
    // Use String() conversion for buyerId to handle format mismatches
    // between req.user.id and buyerId stored in Order model
    const buyerId = String(req.user.id);
    console.log("DIAG review - buyerId:", buyerId, "type:", typeof buyerId);
    console.log("DIAG review - product._id for hasPaidPurchase:", product._id, "type:", product._id ? product._id.constructor.name : "null");
    if (!(await hasPaidPurchase(buyerId, product._id))) {
      return res.status(403).json({ success: false, message: "A completed purchase is required to review this product." });
    }

    const validated = validateReviewInput(req.body?.rating, req.body?.comment);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const review = await Review.create({
      product: product._id,
      buyer: req.user.id,
      rating: validated.rating,
      comment: validated.comment,
    });

    return res.status(201).json({ success: true, message: "Review submitted.", data: review });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: "You have already reviewed this product." });
    }
    console.error("Create buyer review error:", error);
    return res.status(500).json({ success: false, message: "Failed to submit review." });
  }
};

export const updateBuyerReview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid review ID." });
    }

    const validated = validateReviewInput(req.body?.rating, req.body?.comment);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const review = await Review.findOneAndUpdate(
      { _id: id, buyer: req.user.id, isRemoved: { $ne: true } },
      { $set: validated },
      { new: true, runValidators: true }
    );
    if (!review) {
      return res.status(404).json({ success: false, message: "Review not found or you do not have permission to edit it." });
    }

    return res.status(200).json({ success: true, message: "Review updated.", data: review });
  } catch (error) {
    console.error("Update buyer review error:", error);
    return res.status(500).json({ success: false, message: "Failed to update review." });
  }
};

export const deleteBuyerReview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid review ID." });
    }

    const review = await Review.findOneAndDelete({ _id: id, buyer: req.user.id });
    if (!review) {
      return res.status(404).json({ success: false, message: "Review not found or you do not have permission to delete it." });
    }

    return res.status(200).json({ success: true, message: "Review deleted." });
  } catch (error) {
    console.error("Delete buyer review error:", error);
    return res.status(500).json({ success: false, message: "Failed to delete review." });
  }
};

export const getSellerReviews = async (req, res) => {
  try {
    const sellerId = req.user.id;
    const { productId, rating } = req.query;

    const products = await Product.find({ seller: sellerId }).select("_id");

    const productIds = products.map((product) => product._id);

    const filter = {
  product: { $in: productIds },
  isRemoved: false,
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
// Admin: Get All Reviews
export const getAllReviews = async (req, res) => {
  try {
    const reviews = await Review.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "products",
          localField: "product",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1, thumbnail: 1 } }],
          as: "product",
        },
      },
      {
        $addFields: {
          product: { $ifNull: [{ $arrayElemAt: ["$product", 0] }, null] },
        },
      },
      {
        $lookup: {
          from: "user",
          let: { buyerId: "$buyer" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toString: "$_id" }, "$$buyerId"] },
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
    ]);

    res.json({ success: true, reviews });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch reviews",
    });
  }
};

// Admin: Remove Review
export const removeReview = async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Moderation reason is required",
      });
    }

    const review = await Review.findByIdAndUpdate(
      req.params.id,
      {
        isRemoved: true,
        moderationReason: reason.trim(),
        moderatedAt: new Date(),
      },
      { new: true }
    );

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    res.json({
      success: true,
      message: "Review removed successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to remove review",
    });
  }
};
// Buyer: Get Own Reviews
export const getBuyerReviews = async (req, res) => {
  try {
    const buyerId = req.user.id;

    const reviews = await Review.find({ buyer: buyerId })
      .populate("product", "name thumbnail")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      totalReviews: reviews.length,
      reviews,
    });
  } catch (error) {
    console.error("Buyer reviews error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch reviews",
    });
  }
};