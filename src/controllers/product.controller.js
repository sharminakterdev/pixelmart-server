
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Product creation/editing must reference a managed, active category.
// Returns the canonical stored name so casing stays consistent.
const findActiveCategory = async (value) => {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) return null;

  return Category.findOne({
    isActive: true,
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
  })
    .select("name")
    .lean();
};

const validHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const parseStringList = (value) => {
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string")
      ? parsed
      : [];
  } catch {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
};

// Get Featured Approved Products
export const getFeaturedProducts = async (req, res) => {
  try {
    const products = await Product.aggregate([
      { $match: { status: "approved" } },
      { $sort: { totalSales: -1, createdAt: -1 } },
      { $limit: 6 },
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
            { $project: { _id: 0, name: 1, image: 1 } },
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
            { $project: { _id: 0, rating: 1 } },
          ],
          as: "reviewRecords",
        },
      },
      {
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
          reviewRecords: 0,
          productFile: 0,
          productFileData: 0,
          productFileName: 0,
          productFileMimeType: 0,
          productFileKey: 0,
          productFileSize: 0,
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      message: "Featured products fetched successfully",
      data: products,
    });
  } catch (error) {
    console.error("Featured products error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch featured products",
    });
  }
};

// Create Product
export const createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      category,
      thumbnail,
      shortDescription = "",
      previewImages: rawPreviewImages = [],
      tags: rawTags = [],
      fileType,
      fileSize,
      discountPrice,
    } = req.body;
    const previewImages = parseStringList(rawPreviewImages);
    const tags = parseStringList(rawTags);

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof description !== "string" ||
      !description.trim() ||
      typeof category !== "string" ||
      !category.trim() ||
      typeof thumbnail !== "string" ||
      !thumbnail.trim() ||
      typeof fileType !== "string" ||
      !fileType.trim() ||
      typeof fileSize !== "string" ||
      !fileSize.trim() ||
      price === undefined ||
      !req.file
    ) {
      return res.status(400).json({
        success: false,
        message: "All product fields are required.",
      });
    }

    const numericPrice = Number(price);

    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be a valid non-negative number.",
      });
    }

    const activeCategory = await findActiveCategory(category);
    if (!activeCategory) {
      return res.status(400).json({
        success: false,
        message: "Choose an active product category.",
      });
    }

    if (!validHttpUrl(thumbnail)) {
      return res.status(400).json({
        success: false,
        message: "Thumbnail must be a valid HTTP or HTTPS URL.",
      });
    }

    if (
      !Array.isArray(previewImages) ||
      !previewImages.every((image) => typeof image === "string") ||
      !Array.isArray(tags) ||
      !tags.every((tag) => typeof tag === "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Preview images and tags must be lists of text values.",
      });
    }
    if (!previewImages.every((image) => validHttpUrl(image))) {
      return res.status(400).json({
        success: false,
        message: "Preview images must be valid HTTP or HTTPS URLs.",
      });
    }

    const numericDiscount =
      discountPrice === undefined || discountPrice === null || discountPrice === ""
        ? null
        : Number(discountPrice);
    if (
      numericDiscount !== null &&
      (!Number.isFinite(numericDiscount) ||
        numericDiscount < 0 ||
        numericDiscount >= numericPrice)
    ) {
      return res.status(400).json({
        success: false,
        message: "Discount price must be non-negative and lower than the regular price.",
      });
    }

    const product = await Product.create({
      name: name.trim(),
      description: description.trim(),
      price: numericPrice,
      category: activeCategory.name,
      thumbnail: thumbnail.trim(),
      productFileData: req.file.buffer,
      productFileName: req.file.originalname,
      productFileMimeType: req.file.mimetype || "application/octet-stream",
      productFileKey: "",
      productFileSize: req.file.size,
      shortDescription:
        typeof shortDescription === "string" ? shortDescription.trim() : "",
      previewImages: [...new Set(previewImages.map((image) => image.trim()).filter(Boolean))].slice(0, 8),
      tags: [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 20),
      fileType: fileType.trim(),
      fileSize: fileSize.trim(),
      discountPrice: numericDiscount,
      seller: req.user.id,
      status: "pending",
    });
    product.productFileKey = product._id.toString();
    await product.save();

    return res.status(201).json({
      success: true,
      message: "Product submitted successfully for approval.",
      data: {
        _id: product._id,
        name: product.name,
        status: product.status,
        productFileKey: product.productFileKey,
      },
    });
  } catch (error) {
    console.error("Create product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create product.",
    });
  }
};

// Get Seller's Own Products
export const getMyProducts = async (req, res) => {
  try {
    const products = await Product.find({
      seller: req.user.id,
    })
      .sort({ createdAt: -1 })
      .select("-productFile -productFileKey")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Your products fetched successfully.",
      data: products,
    });
  } catch (error) {
    console.error("Get my products error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch your products.",
    });
  }
};

// Update Seller's Own Product
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const currentProduct = await Product.findOne({
      _id: id,
      seller: req.user.id,
    })
      .select("price discountPrice productFileKey category")
      .lean();
    if (!currentProduct) {
      return res.status(404).json({
        success: false,
        message: "Product not found or you do not have permission to update it.",
      });
    }

    const allowedFields = [
      "name",
      "description",
      "price",
      "category",
      "thumbnail",
      "shortDescription",
      "previewImages",
      "discountPrice",
      "tags",
      "fileType",
      "fileSize",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    if (
      updates.name !== undefined &&
      (typeof updates.name !== "string" || !updates.name.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Product name is required.",
      });
    }

    if (
      updates.description !== undefined &&
      (typeof updates.description !== "string" ||
        !updates.description.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Product description is required.",
      });
    }

    if (
      updates.category !== undefined &&
      (typeof updates.category !== "string" || !updates.category.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Product category is required.",
      });
    }

    // Changing to a different category requires an active managed category.
    // Keeping the product's existing category (including legacy values that
    // predate category management) remains allowed.
    if (
      updates.category !== undefined &&
      updates.category.trim().toLowerCase() !==
        (currentProduct.category || "").trim().toLowerCase()
    ) {
      const activeCategory = await findActiveCategory(updates.category);
      if (!activeCategory) {
        return res.status(400).json({
          success: false,
          message: "Choose an active product category.",
        });
      }

      updates.category = activeCategory.name;
    }

    if (
      updates.thumbnail !== undefined &&
      !validHttpUrl(updates.thumbnail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Thumbnail must be a valid HTTP or HTTPS URL.",
      });
    }

    for (const field of ["thumbnail"]) {
      if (
        updates[field] !== undefined &&
        (typeof updates[field] !== "string" || !updates[field].trim())
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} is required.`,
        });
      }
    }

    if (updates.price !== undefined) {
      updates.price = Number(updates.price);

      if (!Number.isFinite(updates.price) || updates.price < 0) {
        return res.status(400).json({
          success: false,
          message: "Price must be a valid non-negative number.",
        });
      }
    }

    for (const field of ["previewImages", "tags"]) {
      if (
        updates[field] !== undefined &&
        (!Array.isArray(updates[field]) ||
          !updates[field].every((value) => typeof value === "string"))
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} must be a list of text values.`,
        });
      }
    }
    if (
      updates.previewImages &&
      !updates.previewImages.every((image) => validHttpUrl(image))
    ) {
      return res.status(400).json({
        success: false,
        message: "Preview images must be valid HTTP or HTTPS URLs.",
      });
    }

    if (updates.discountPrice !== undefined && updates.discountPrice !== null && updates.discountPrice !== "") {
      updates.discountPrice = Number(updates.discountPrice);
      if (
        !Number.isFinite(updates.discountPrice) ||
        updates.discountPrice < 0 ||
        updates.discountPrice >= (updates.price ?? currentProduct.price)
      ) {
        return res.status(400).json({
          success: false,
          message: "Discount price must be non-negative and lower than the regular price.",
        });
      }
    } else if (updates.discountPrice === "") {
      updates.discountPrice = null;
    }

    const finalDiscount =
      updates.discountPrice === undefined
        ? currentProduct.discountPrice
        : updates.discountPrice;
    if (
      finalDiscount !== null &&
      finalDiscount !== undefined &&
      finalDiscount >= (updates.price ?? currentProduct.price)
    ) {
      return res.status(400).json({
        success: false,
        message: "Discount price must remain lower than the regular price.",
      });
    }

    for (const field of ["previewImages", "tags"]) {
      if (updates[field]) {
        updates[field] = [...new Set(updates[field].map((value) => value.trim()).filter(Boolean))];
      }
    }

    for (const field of ["name", "description", "category", "thumbnail"]) {
      if (updates[field] !== undefined) {
        updates[field] = updates[field].trim();
      }
    }
    if (req.file) {
      updates.productFileData = req.file.buffer;
      updates.productFileName = req.file.originalname;
      updates.productFileMimeType = req.file.mimetype || "application/octet-stream";
      updates.productFileSize = req.file.size;
      updates.productFileKey = currentProduct._id.toString();
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        seller: req.user.id,
      },
      {
        $set: {
          ...updates,
          status: "pending",
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found or you do not have permission to update it.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product updated and submitted for approval.",
      data: {
        _id: product._id,
        name: product.name,
        status: product.status,
      },
    });
  } catch (error) {
    console.error("Update product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update product.",
    });
  }
};

// Delete Seller's Own Product
export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await Product.findOneAndDelete({
      _id: id,
      seller: req.user.id,
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found or you do not have permission to delete it.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product deleted successfully.",
    });
  } catch (error) {
    console.error("Delete product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete product.",
    });
  }
};
// Get All Approved Products
export const getAllProducts = async (req, res) => {
  try {
    const products = await Product.find({ status: "approved" })
      .sort({ createdAt: -1 })
      .select("-productFile -productFileKey")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Products fetched successfully.",
      data: products,
    });
  } catch (error) {
    console.error("Get all products error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch products.",
    });
  }
};
