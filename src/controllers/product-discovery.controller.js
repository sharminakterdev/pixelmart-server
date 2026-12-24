
import Product from "../models/Product.js";

export const discoverProducts = async (req, res) => {
  try {
    const {
      search = "",
      category = "",
      sort = "newest",
      page = "1",
      limit = "8",
    } = req.query;

    // Pagination
    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(50, Math.max(1, Number(limit) || 8));

    const skip = (currentPage - 1) * pageLimit;

    // Only approved products
    const query = {
      status: "approved",
    };

    // Search products
    if (search.trim()) {
      query.$or = [
        {
          name: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          description: {
            $regex: search.trim(),
            $options: "i",
          },
        },
        {
          category: {
            $regex: search.trim(),
            $options: "i",
          },
        },
      ];
    }

    // Filter by category
    if (category.trim()) {
      query.category = {
        $regex: `^${category.trim()}$`,
        $options: "i",
      };
    }

    // Sorting
    const sortOptions = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      price_low: { price: 1 },
      price_high: { price: -1 },
      popular: { totalSales: -1 },
      rating: { rating: -1 },
    };

    const sortQuery = sortOptions[sort] || sortOptions.newest;

    // Get products and total count
    const [products, totalProducts] = await Promise.all([
      Product.find(query)
        .sort(sortQuery)
        .skip(skip)
        .limit(pageLimit)
        .lean(),

      Product.countDocuments(query),
    ]);

    const totalPages = Math.ceil(totalProducts / pageLimit);

    return res.status(200).json({
      success: true,
      message: "Products discovered successfully.",
      data: products,
      pagination: {
        currentPage,
        limit: pageLimit,
        totalProducts,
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
