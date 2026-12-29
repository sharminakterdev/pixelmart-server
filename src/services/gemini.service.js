
import { GoogleGenAI } from "@google/genai";

export const MAX_RECOMMENDATIONS = 6;
const MAX_REASON_LENGTH = 220;

// Lazily created so the server can boot without GEMINI_API_KEY
// (the controller answers 503 until the key is configured).
let client;

const getClient = () => {
  if (!client) {
    client = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: "v1beta",
    });
  }
  return client;
};

// Upstream overload (429/5xx) is usually momentary, so retry briefly
// before surfacing an error to the caller.
const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const generateWithRetry = async (payload) => {
  let lastError;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      return await getClient().models.generateContent(payload);
    } catch (error) {
      lastError = error;
      const isTransient = TRANSIENT_STATUSES.has(Number(error?.status));

      if (!isTransient || attempt === MAX_ATTEMPTS - 1) throw error;
      await sleep(500 * 2 ** attempt);
    }
  }

  throw lastError;
};

/**
 * Normalizes whatever Gemini returned into `[{ id, reason }]`.
 * Tolerates legacy `{ productIds: [...] }` payloads, malformed entries
 * and missing reasons. Never throws.
 */
const normalizeRecommendations = (payload) => {
  const raw = Array.isArray(payload?.recommendations)
    ? payload.recommendations
    : Array.isArray(payload?.productIds)
      ? payload.productIds.map((id) => ({ id, reason: "" }))
      : [];

  return raw
    .map((entry) => {
      const id =
        typeof entry === "string"
          ? entry.trim()
          : typeof entry?.id === "string"
            ? entry.id.trim()
            : "";
      const reason =
        typeof entry?.reason === "string"
          ? entry.reason.trim().slice(0, MAX_REASON_LENGTH)
          : "";
      return { id, reason };
    })
    .filter((entry) => entry.id);
};

/**
 * Asks Gemini to rank real, approved catalog products for a user prompt.
 * Only fields that actually exist in the Product document are exposed.
 */
export const getProductRecommendations = async (query, products) => {
  const catalog = products.map((product) => ({
    id: product._id.toString(),
    name: product.name,
    description: product.shortDescription || product.description,
    category: product.category,
    price: product.discountPrice ?? product.price,
    tags: product.tags,
    fileType: product.fileType,
    rating: product.rating,
  }));

  const response = await generateWithRetry({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    contents: `
      You are a digital product recommendation assistant for PixelMart, a marketplace for digital assets.

      User request:
      ${query}

      Available product catalog (only these products exist):
      ${JSON.stringify(catalog)}

      Recommend at most ${MAX_RECOMMENDATIONS} products that best match the user request.
      Rules:
      - Only use product IDs from the provided catalog. Never invent products or IDs.
      - For every recommendation, write a short, specific reason (max 20 words) grounded in the product's real name, description, category, tags or file type. Never invent attributes that are not in the catalog.
      - If nothing is relevant, return an empty recommendations array.
      - Respond with JSON only, in this exact shape:
        { "recommendations": [ { "id": "<catalog id>", "reason": "<why it matches>" } ] }
    `,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "OBJECT",
        properties: {
          recommendations: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                id: { type: "STRING" },
                reason: { type: "STRING" },
              },
              required: ["id"],
            },
          },
        },
        required: ["recommendations"],
      },
    },
  });

  let parsed = {};
  try {
    parsed = JSON.parse(response.text || "{}");
  } catch {
    parsed = {};
  }

  return normalizeRecommendations(parsed).slice(0, MAX_RECOMMENDATIONS);
};
