
import mongoose from "mongoose";
import Category from "../models/Category.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MAX_CATEGORY_NAME_LENGTH = 60;

const findDuplicateCategory = async (name, excludeId = null) => {
  const query = {
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return Category.exists(query);
};

// Public: active category names for seller dropdowns and public filters.
// Returns the same { success, data: string[] } shape as before so existing
// consumers (Add Product, Explore Products) keep working unchanged.
export const getActiveCategories = async (_req, res) => {
  try {
    const categories = await Category.find({ isActive: true })
      .select("name")
      .lean();

    return res.status(200).json({
      success: true,
      data: categories
        .map((category) => category.name)
        .sort((left, right) => left.localeCompare(right)),
    });
  } catch (error) {
    console.error("Get active categories error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch product categories.",
    });
  }
};

// Admin: list every category (active and inactive) for management.
export const getAllCategories = async (_req, res) => {
  try {
    const categories = await Category.find({})
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    console.error("Get all categories error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch categories.",
    });
  }
};

// Admin: create a new active category.
export const createCategory = async (req, res) => {
  try {
    const name =
      typeof req.body?.name === "string" ? req.body.name.trim() : "";

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Category name is required.",
      });
    }

    if (name.length > MAX_CATEGORY_NAME_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`,
      });
    }

    const duplicate = await findDuplicateCategory(name);
    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }

    const category = await Category.create({ name });

    return res.status(201).json({
      success: true,
      message: "Category created successfully.",
      data: category,
    });
  } catch (error) {
    console.error("Create category error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create category.",
    });
  }
};

// Admin: rename a category and/or activate / deactivate it.
// Categories are never deleted permanently; deactivation hides them from
// sellers while preserving products that already use them.
export const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const updates = {};

    if (req.body?.name !== undefined) {
      if (typeof req.body.name !== "string" || !req.body.name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Category name is required.",
        });
      }

      const name = req.body.name.trim();

      if (name.length > MAX_CATEGORY_NAME_LENGTH) {
        return res.status(400).json({
          success: false,
          message: `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`,
        });
      }

      const duplicate = await findDuplicateCategory(name, id);
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: "A category with this name already exists.",
        });
      }

      updates.name = name;
    }

    if (req.body?.isActive !== undefined) {
      if (typeof req.body.isActive !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isActive must be a boolean.",
        });
      }

      updates.isActive = req.body.isActive;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    const category = await Category.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category updated successfully.",
      data: category,
    });
  } catch (error) {
    console.error("Update category error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update category.",
    });
  }
};
