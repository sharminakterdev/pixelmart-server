
import Product from "../models/Product.js";
import Review from "../models/Review.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// NOTE: Product categories are now served by category.controller.js
// (getActiveCategories) from the managed `categories` collection.
// The previous implementation (Product.distinct on approved products)
// depended on existing approved products and has been removed.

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
      if (value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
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
      match.category = { $regex: `^${escapeRegex(category.trim())}$`, $options: "i" };
    }

    if (fileType.trim()) {
      match.fileType = { $regex: `^${escapeRegex(fileType.trim())}$`, $options: "i" };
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

    const needsReviewStats = minRatingValue !== undefined || sort === "rating";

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

export const recommendProducts = async (req, res) => {
  const prompt = typeof req.body?.query === "string" ? req.body.query.trim() : "";

  if (!prompt || prompt.length > 500) {
    return res.status(400).json({
      success: false,
      message: "Enter a product request between 1 and 500 characters.",
    });
  }

  if (!process.env.AI_API_KEY) {
    return res.status(503).json({
      success: false,
      message: "AI recommendations are not configured yet.",
    });
  }

  try {
    const products = await Product.find({ status: "approved" })
      .select("_id name shortDescription description category price discountPrice tags fileType")
      .sort({ totalSales: -1, createdAt: -1 })
      .limit(40)
      .lean();

    if (products.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Recommend relevant marketplace products based on the user request. Return JSON only in the shape {"productIds":["id"]}. Use only IDs present in the supplied catalog and return at most 6 IDs.',
          },
          {
            role: "user",
            content: JSON.stringify({
              request: prompt,
              catalog: products.map((product) => ({
                id: product._id.toString(),
                name: product.name,
                description: product.shortDescription || product.description,
                category: product.category,
                price: product.discountPrice ?? product.price,
                tags: product.tags,
                fileType: product.fileType,
              })),
            }),
          },
        ],
      }),
    });

    if (!aiResponse.ok) {
      console.error("AI recommendation provider returned", aiResponse.status);
      return res.status(502).json({
        success: false,
        message: "Recommendations are temporarily unavailable. Please try again.",
      });
    }

    const completion = await aiResponse.json();
    const recommendation = JSON.parse(completion.choices?.[0]?.message?.content || "{}");
    const allowedIds = new Set(products.map((product) => product._id.toString()));
    const recommendedIds = Array.isArray(recommendation.productIds)
      ? recommendation.productIds.filter((id) => allowedIds.has(id)).slice(0, 6)
      : [];
    const byId = new Map(products.map((product) => [product._id.toString(), product]));

    return res.status(200).json({
      success: true,
      data: recommendedIds.map((id) => byId.get(id)),
    });
  } catch (error) {
    console.error("AI recommendation error:", error);
    return res.status(502).json({
      success: false,
      message: "Recommendations are temporarily unavailable. Please try again.",
    });
  }
};
