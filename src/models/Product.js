
import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
    },

    shortDescription: {
      type: String,
      default: "",
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    category: {
      type: String,
      required: true,
    },

    thumbnail: {
      type: String,
      required: true,
    },

    productFile: {
      type: String,
      default: "",
      select: false,
    },

    productFileData: {
      type: Buffer,
      select: false,
    },

    productFileName: {
      type: String,
      default: "",
      select: false,
    },

    productFileMimeType: {
      type: String,
      default: "application/octet-stream",
      select: false,
    },

    productFileSize: {
      type: Number,
      default: 0,
      select: false,
    },

    productFileKey: {
      type: String,
      default: "",
      select: false,
    },

    previewImages: {
      type: [String],
      default: [],
    },

    tags: {
      type: [String],
      default: [],
      index: true,
    },

    fileType: {
      type: String,
      default: "",
      index: true,
    },

    fileSize: {
      type: String,
      default: "",
    },

    discountPrice: {
      type: Number,
      min: 0,
      default: null,
    },

    seller: {
      type: String,
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "archived"],
      default: "pending",
      index: true,
    },
    rejectionReason: {
      type: String,
      default: "",
    },

    rating: {
      type: Number,
      default: 0,
    },

    totalSales: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ status: 1, totalSales: -1 });
productSchema.index({ status: 1, price: 1 });
productSchema.index({ status: 1, rating: -1 });

const Product = mongoose.model("Product", productSchema);

export default Product;