
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import {
  getChatReply,
  MAX_CHAT_HISTORY,
  MAX_CHAT_PRODUCTS,
  MAX_CHAT_CONTENT_LENGTH,
} from "../services/chat.service.js";

// Hard cap on a single request so oversized payloads are rejected
// before any Gemini call is made.
const MAX_REQUEST_MESSAGES = 40;
const ALLOWED_ROLES = new Set(["user", "assistant"]);

/**
 * Validates the incoming conversation and trims it to the last
 * MAX_CHAT_HISTORY messages. Returns `{ messages }` or `{ error }`.
 */
const normalizeMessages = (raw) => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: "messages must be a non-empty array." };
  }

  if (raw.length > MAX_REQUEST_MESSAGES) {
    return {
      error: `A conversation turn may include at most ${MAX_REQUEST_MESSAGES} messages.`,
    };
  }

  const messages = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") {
      return { error: "Each message must be an object." };
    }

    if (!ALLOWED_ROLES.has(entry.role)) {
      return { error: 'Message role must be either "user" or "assistant".' };
    }

    if (typeof entry.content !== "string" || !entry.content.trim()) {
      return { error: "Each message must have non-empty text content." };
    }

    const content = entry.content.trim();

    if (content.length > MAX_CHAT_CONTENT_LENGTH) {
      return {
        error: `Messages must be at most ${MAX_CHAT_CONTENT_LENGTH} characters.`,
      };
    }

    messages.push({ role: entry.role, content });
  }

  if (messages[messages.length - 1].role !== "user") {
    return { error: "The last message must come from the user." };
  }

  return { messages: messages.slice(-MAX_CHAT_HISTORY) };
};

// Hybrid AI chat: general questions + approved product recommendations
export const chat = async (req, res) => {
  const { messages: validated, error } = normalizeMessages(req.body?.messages);

  if (error) {
    return res.status(400).json({ success: false, message: error });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      success: false,
      message: "AI chat is not configured yet.",
    });
  }

  try {
    // Only approved products are ever eligible for recommendation.
    // Sensitive product file fields are select:false in the schema.
    const products = await Product.find({ status: "approved" })
      .select(
        "_id name shortDescription description category price discountPrice tags fileType thumbnail rating"
      )
      .sort({ totalSales: -1, createdAt: -1 })
      .limit(40)
      .lean();

    const result = await getChatReply(validated, products);

    // Validate every AI-generated ID against the retrieved catalog,
    // drop duplicates and enforce the maximum recommendation count.
    const allowedIds = new Set(
      products.map((product) => product._id.toString())
    );
    const seenIds = new Set();
    const validRecommendations = [];

    for (const entry of result.products) {
      if (!allowedIds.has(entry.id) || seenIds.has(entry.id)) continue;
      seenIds.add(entry.id);
      validRecommendations.push(entry);
      if (validRecommendations.length >= MAX_CHAT_PRODUCTS) break;
    }

    // A product-typed reply with no surviving IDs degrades to a
    // plain-text answer instead of an empty product shelf.
    const type =
      result.type === "product" && validRecommendations.length > 0
        ? "product"
        : "general";

    const productMap = new Map(
      products.map((product) => [product._id.toString(), product])
    );

    const recommendedProducts = validRecommendations.map((entry) =>
      productMap.get(entry.id)
    );

    // Real review statistics so the UI can show a trustworthy rating.
    let statsMap = new Map();

    if (recommendedProducts.length) {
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

      statsMap = new Map(
        reviewStats.map((stat) => [stat._id.toString(), stat])
      );
    }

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
      data: {
        type,
        reply:
          result.reply ||
          (type === "product"
            ? "Here are some products that match your request."
            : "I could not find a matching answer. Please try again."),
        products: type === "product" ? data : [],
      },
    });
  } catch (error) {
    console.error("Gemini chat error:", error);

    return res.status(502).json({
      success: false,
      message: "AI chat is temporarily unavailable. Please try again.",
    });
  }
};

export default chat;
