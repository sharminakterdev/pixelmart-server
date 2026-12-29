
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import {
  getProductRecommendations,
  MAX_RECOMMENDATIONS,
} from "../services/gemini.service.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Marketplace highlights
export const getMarketplaceHighlights = async (_req, res) => {
  try {
    const [creators, reviews] = await Promise.all([
      Product.aggregate([
        { $match: { status: "approved" } },
        {
          $group: {
            _id: "$seller",
            productCount: { $sum: 1 },
            totalSales: { $sum: "$totalSales" },
          },
        },
        { $sort: { totalSales: -1, productCount: -1 } },
        { $limit: 4 },
        {
          $lookup: {
            from: "user",
            let: { sellerId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: [{ $toString: "$_id" }, "$$sellerId"] },
                      { $eq: ["$role", "seller"] },
                      { $ne: ["$status", "suspended"] },
                    ],
                  },
                },
              },
              { $project: { _id: 0, name: 1, image: 1, bio: 1 } },
            ],
            as: "profile",
          },
        },
        { $unwind: "$profile" },
        {
          $project: {
            _id: 0,
            name: "$profile.name",
            image: "$profile.image",
            bio: "$profile.bio",
            productCount: 1,
            totalSales: 1,
          },
        },
      ]),
      Review.aggregate([
        { $match: { isRemoved: { $ne: true } } },
        {
          $lookup: {
            from: "products",
            localField: "product",
            foreignField: "_id",
            pipeline: [
              { $match: { status: "approved" } },
              { $project: { name: 1, thumbnail: 1 } },
            ],
            as: "product",
          },
        },
        { $unwind: "$product" },
        { $sort: { createdAt: -1 } },
        { $limit: 4 },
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
          $project: {
            rating: 1,
            comment: 1,
            createdAt: 1,
            product: { _id: 1, name: 1 },
            buyerProfile: { $arrayElemAt: ["$buyerProfile", 0] },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      data: { creators, reviews },
    });
  } catch (error) {
    console.error("Get marketplace highlights error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch marketplace highlights.",
    });
  }
};

// Seller information
const sellerLookupStage = {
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
      { $project: { _id: 0, name: 1, image: 1 } },
    ],
    as: "sellerProfile",
  },
};

// Product review information
const reviewLookupStage = {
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
      { $project: { _id: 0, rating: 1 } },
    ],
    as: "reviewRecords",
  },
};

const reviewStatsStage = {
  $addFields: {
    reviewCount: { $size: "$reviewRecords" },
    averageRating: {
      $cond: [
        { $gt: [{ $size: "$reviewRecords" }, 0] },
        { $avg: "$reviewRecords.rating" },
        null,
      ],
    },
  },
};

// Product discovery, search, filter and pagination
export const discoverProducts = async (req, res) => {
  try {
    const {
      search = "",
      category = "",
      sort = "newest",
      page = "1",
      limit = "8",
      minPrice,
      maxPrice,
      minRating,
      fileType = "",
    } = req.query;

    const minPriceValue = minPrice === "" ? undefined : minPrice;
    const maxPriceValue = maxPrice === "" ? undefined : maxPrice;
    const minRatingValue = minRating === "" ? undefined : minRating;

    const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const pageLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 8));
    const skip = (currentPage - 1) * pageLimit;

    const numericFilters = {
      minPrice: minPriceValue,
      maxPrice: maxPriceValue,
      minRating: minRatingValue,
    };

    for (const [field, value] of Object.entries(numericFilters)) {
      if (
        value !== undefined &&
        (!Number.isFinite(Number(value)) || Number(value) < 0)
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} must be a non-negative number.`,
        });
      }
    }

    if (minRatingValue !== undefined && Number(minRatingValue) > 5) {
      return res.status(400).json({
        success: false,
        message: "minRating cannot be greater than 5.",
      });
    }

    if (
      minPriceValue !== undefined &&
      maxPriceValue !== undefined &&
      Number(minPriceValue) > Number(maxPriceValue)
    ) {
      return res.status(400).json({
        success: false,
        message: "minPrice cannot be greater than maxPrice.",
      });
    }

    const sortOptions = Object.freeze({
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      price_low: { effectivePrice: 1 },
      price_high: { effectivePrice: -1 },
      popular: { totalSales: -1 },
      rating: { averageRating: -1 },
    });

    const sortQuery = sortOptions[sort] || sortOptions.newest;
    const match = { status: "approved" };

    if (category.trim()) {
      match.category = {
        $regex: `^${escapeRegex(category.trim())}$`,
        $options: "i",
      };
    }

    if (fileType.trim()) {
      match.fileType = {
        $regex: `^${escapeRegex(fileType.trim())}$`,
        $options: "i",
      };
    }

    const pipeline = [
      { $match: match },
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
    ];

    const price = {};
    if (minPriceValue !== undefined) price.$gte = Number(minPriceValue);
    if (maxPriceValue !== undefined) price.$lte = Number(maxPriceValue);

    if (Object.keys(price).length) {
      pipeline.push({ $match: { effectivePrice: price } });
    }

    if (search.trim()) {
      const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

      pipeline.push(
        sellerLookupStage,
        {
          $match: {
            $or: [
              { name: searchRegex },
              { description: searchRegex },
              { shortDescription: searchRegex },
              { category: searchRegex },
              { tags: searchRegex },
              { fileType: searchRegex },
              { "sellerProfile.name": searchRegex },
            ],
          },
        }
      );
    }

    const needsReviewStats =
      minRatingValue !== undefined || sort === "rating";

    if (needsReviewStats) {
      pipeline.push(reviewLookupStage, reviewStatsStage);
    }

    if (minRatingValue !== undefined) {
      pipeline.push({
        $match: { averageRating: { $gte: Number(minRatingValue) } },
      });
    }

    const productPagePipeline = [
      { $skip: skip },
      { $limit: pageLimit },
    ];

    if (!needsReviewStats) {
      productPagePipeline.push(reviewLookupStage, reviewStatsStage);
    }

    if (!search.trim()) {
      productPagePipeline.push(sellerLookupStage);
    }

    productPagePipeline.push(
      {
        $addFields: {
          sellerProfile: {
            $ifNull: [{ $arrayElemAt: ["$sellerProfile", 0] }, null],
          },
        },
      },
      {
        $project: {
          reviewRecords: 0,
          productFile: 0,
          productFileData: 0,
          productFileName: 0,
          productFileMimeType: 0,
          productFileKey: 0,
          productFileSize: 0,
        },
      }
    );

    pipeline.push(
      { $sort: sortQuery },
      {
        $facet: {
          data: productPagePipeline,
          total: [{ $count: "count" }],
        },
      }
    );

    const [result] = await Product.aggregate(pipeline);

    const products = result?.data || [];
    const totalProducts = result?.total[0]?.count || 0;
    const totalPages = Math.ceil(totalProducts / pageLimit);

    return res.status(200).json({
      success: true,
      message: "Products discovered successfully.",
      data: products,
      pagination: {
        page: currentPage,
        currentPage,
        limit: pageLimit,
        pageSize: pageLimit,
        total: totalProducts,
        totalProducts,
        totalCount: totalProducts,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1,
      },
    });
  } catch (error) {
    console.error("Discover products error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to discover products.",
    });
  }
};

// Gemini AI product recommendations
export const recommendProducts = async (req, res) => {
  const prompt =
    typeof req.body?.query === "string" ? req.body.query.trim() : "";

  if (!prompt || prompt.length > 500) {
    return res.status(400).json({
      success: false,
      message: "Enter a product request between 1 and 500 characters.",
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      success: false,
      message: "AI recommendations are not configured yet.",
    });
  }

  try {
    // Only approved products are ever eligible for recommendation.
    const products = await Product.find({ status: "approved" })
      .select(
        "_id name shortDescription description category price discountPrice tags fileType thumbnail rating"
      )
      .sort({ totalSales: -1, createdAt: -1 })
      .limit(40)
      .lean();

    if (!products.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    const recommendations = await getProductRecommendations(prompt, products);

    // Validate every AI-generated ID against the retrieved catalog,
    // drop duplicates and enforce the maximum recommendation count.
    const allowedIds = new Set(
      products.map((product) => product._id.toString())
    );
    const seenIds = new Set();
    const validRecommendations = [];

    for (const entry of recommendations) {
      if (!allowedIds.has(entry.id) || seenIds.has(entry.id)) continue;
      seenIds.add(entry.id);
      validRecommendations.push(entry);
      if (validRecommendations.length >= MAX_RECOMMENDATIONS) break;
    }

    if (!validRecommendations.length) {
      return res.status(200).json({ success: true, data: [] });
    }

    const productMap = new Map(
      products.map((product) => [product._id.toString(), product])
    );

    const recommendedProducts = validRecommendations.map((entry) =>
      productMap.get(entry.id)
    );

    // Real review statistics so the UI can show a trustworthy rating.
    const reviewStats = await Review.aggregate([
      {
        $match: {
          product: { $in: recommendedProducts.map((product) => product._id) },
          isRemoved: { $ne: true },
        },
      },
      {
        $group: {
          _id: "$product",
          reviewCount: { $sum: 1 },
          averageRating: { $avg: "$rating" },
        },
      },
    ]);

    const statsMap = new Map(
      reviewStats.map((stat) => [stat._id.toString(), stat])
    );

    const data = recommendedProducts.map((product) => {
      const stats = statsMap.get(product._id.toString());
      const match = validRecommendations.find(
        (entry) => entry.id === product._id.toString()
      );

      return {
        _id: product._id,
        name: product.name,
        description: product.description,
        shortDescription: product.shortDescription,
        category: product.category,
        price: product.price,
        discountPrice: product.discountPrice ?? null,
        thumbnail: product.thumbnail,
        fileType: product.fileType,
        tags: product.tags || [],
        averageRating: stats
          ? Math.round(stats.averageRating * 10) / 10
          : null,
        reviewCount: stats?.reviewCount || 0,
        // Only surfaced when the AI actually produced one; never invented.
        reason: match?.reason || null,
      };
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Gemini recommendation error:", error);

    return res.status(502).json({
      success: false,
      message: "Recommendations are temporarily unavailable. Please try again.",
    });
  }
};

