
import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    buyer: {
      type: String,
      required: true,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    comment: {
      type: String,
      required: true,
      trim: true,
    },
    isRemoved: {
  type: Boolean,
  default: false,
},
moderationReason: {
  type: String,
  default: "",
},
moderatedAt: {
  type: Date,
  default: null,
},
  },
  { timestamps: true }
);

reviewSchema.index({ product: 1, buyer: 1 }, { unique: true });
reviewSchema.index({ product: 1, isRemoved: 1, createdAt: -1 });

const Review = mongoose.model("Review", reviewSchema);

export default Review;
