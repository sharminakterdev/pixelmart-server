
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
});

export const getRecommendedProductIds = async (query, products) => {
  const catalog = products.map((product) => ({
    id: product._id.toString(),
    name: product.name,
    description: product.shortDescription || product.description,
    category: product.category,
    price: product.discountPrice ?? product.price,
    tags: product.tags,
    fileType: product.fileType,
  }));

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    contents: `
      You are a digital product recommendation assistant for PixelMart.

      User request:
      ${query}

      Available product catalog:
      ${JSON.stringify(catalog)}

      Recommend the most relevant products.
      Only use product IDs from the provided catalog.
      Never invent products or product IDs.
      Return at most 6 product IDs.
      If nothing is relevant, return an empty array.
    `,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "OBJECT",
        properties: {
          productIds: {
            type: "ARRAY",
            items: {
              type: "STRING",
            },
          },
        },
        required: ["productIds"],
      },
    },
  });

  return JSON.parse(response.text || "{}");
};
