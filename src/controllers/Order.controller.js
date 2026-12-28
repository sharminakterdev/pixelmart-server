
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import stripe from "../config/stripe.js";

export const createCheckoutSession = async (req, res) => {
  let order;

  try {
    const { productId } = req.body;

    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "A product ID is required.",
      });
    }

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await Product.findOne({
      _id: productId,
      status: "approved",
    }).lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Approved product not found.",
      });
    }

    const finalPrice =
      product.discountPrice !== null &&
      product.discountPrice !== undefined &&
      product.discountPrice < product.price
        ? product.discountPrice
        : product.price;
    const amount = Math.round(finalPrice * 100);
    if (!Number.isSafeInteger(amount) || amount < 1) {
      return res.status(400).json({
        success: false,
        message: "This product cannot be checked out at its current price.",
      });
    }

    const currency = (process.env.STRIPE_CURRENCY || "bdt").toLowerCase();
    if (!/^[a-z]{3}$/.test(currency)) {
      return res.status(500).json({
        success: false,
        message: "STRIPE_CURRENCY must be a three-letter currency code.",
      });
    }

    order = await Order.create({
      buyerId: req.user.id,
      items: [
        {
          productId: product._id,
          sellerId: product.seller,
          name: product.name,
          price: finalPrice,
          regularPrice: product.price,
          discountAmount: product.price - finalPrice,
          quantity: 1,
          thumbnail: product.thumbnail,
        },
      ],
      totalAmount: finalPrice,
    });

    const appUrl =
      process.env.FRONTEND_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency,
            product_data: { name: product.name },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      client_reference_id: req.user.id,
      customer_email: req.user.email,
      metadata: {
        orderId: order._id.toString(),
        buyerId: req.user.id,
      },
      success_url: `${appUrl}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/payment-cancelled?session_id={CHECKOUT_SESSION_ID}`,
    });

    order.stripeSessionId = checkoutSession.id;
    await order.save();

    return res.status(201).json({
      success: true,
      data: { checkoutUrl: checkoutSession.url },
    });
  } catch (error) {
    if (order) {
      try {
        await Order.deleteOne({ _id: order._id, buyerId: req.user.id });
      } catch (cleanupError) {
        console.error("Failed to remove incomplete checkout order:", cleanupError);
      }
    }
    console.error("Create checkout session error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to start checkout. Please try again.",
    });
  }
};

export const confirmCheckoutSession = async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (typeof sessionId !== "string" || !sessionId) {
      return res.status(400).json({
        success: false,
        message: "A checkout session ID is required.",
      });
    }

    const order = await Order.findOne({
      stripeSessionId: sessionId,
      buyerId: req.user.id,
    });
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found for this account.",
      });
    }

    const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);
    if (
      checkoutSession.metadata?.orderId !== order._id.toString() ||
      checkoutSession.client_reference_id !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: "Checkout session does not match this order.",
      });
    }

    if (checkoutSession.payment_status !== "paid") {
      return res.status(409).json({
        success: false,
        message: "Payment has not been confirmed yet.",
      });
    }

    const paidOrder = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: { $ne: "paid" } },
      {
        $set: {
          paymentStatus: "paid",
          orderStatus: "completed",
          paidAt: new Date(),
          stripePaymentIntentId:
            typeof checkoutSession.payment_intent === "string"
              ? checkoutSession.payment_intent
              : checkoutSession.payment_intent?.id || null,
        },
      },
      { new: true }
    );

    if (paidOrder) {
      await Product.bulkWrite(
        paidOrder.items.map((item) => ({
          updateOne: {
            filter: { _id: item.productId },
            update: {
              $inc: { totalSales: item.quantity || 1 },
            },
          },
        }))
      );
    }

    return res.status(200).json({
      success: true,
      message: "Payment confirmed.",
      data: { orderId: order._id.toString() },
    });
  } catch (error) {
    console.error("Confirm checkout session error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to confirm payment.",
    });
  }
};

export const cancelCheckoutSession = async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (typeof sessionId !== "string" || !sessionId) {
      return res.status(400).json({
        success: false,
        message: "A checkout session ID is required.",
      });
    }

    const order = await Order.findOne({
      stripeSessionId: sessionId,
      buyerId: req.user.id,
    });
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found for this account.",
      });
    }

    const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);
    if (checkoutSession.payment_status === "paid") {
      return res.status(409).json({
        success: false,
        message: "This order has already been paid.",
      });
    }

    if (checkoutSession.status === "open") {
      await stripe.checkout.sessions.expire(sessionId);
    }

    order.paymentStatus = "failed";
    order.orderStatus = "cancelled";
    await order.save();

    return res.status(200).json({
      success: true,
      message: "Checkout cancelled.",
    });
  } catch (error) {
    console.error("Cancel checkout session error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to cancel checkout.",
    });
  }
};

export const getSellerOrders = async (req, res) => {
  try {
    const sellerId = req.user.id;

    const orders = await Order.find({
      "items.sellerId": sellerId,
    }).sort({ createdAt: -1 }).lean();

    const sellerOrders = orders.map((order) => {
      const items = order.items.filter(
        (item) => item.sellerId === sellerId
      );

      return {
        _id: order._id,
        buyerId: order.buyerId,
        items,
        totalAmount: items.reduce(
          (sum, item) => sum + item.price * (item.quantity || 1),
          0
        ),
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        createdAt: order.createdAt,
      };
    });

    res.status(200).json({
      success: true,
      orders: sellerOrders,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch seller orders",
    });
  }
};
// Admin: Get All Orders
export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "user",
          let: { buyerId: "$buyerId" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toString: "$_id" }, "$$buyerId"] },
              },
            },
            { $project: { _id: 0, name: 1, email: 1 } },
          ],
          as: "buyerProfile",
        },
      },
      {
        $addFields: {
          buyerProfile: {
            $ifNull: [{ $arrayElemAt: ["$buyerProfile", 0] }, null],
          },
        },
      },
    ]);

    res.status(200).json({
      success: true,
      orders,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch all orders",
    });
  }
};
// Get logged-in buyer's orders
export const getBuyerOrders = async (req, res) => {
  try {
    const buyerId = req.user.id;

    const orders = await Order.find({ buyerId })
      .sort({ createdAt: -1 })
      .lean();

    const buyerOrders = orders.map((order) => ({
      _id: order._id,
      items: order.items,
      totalAmount: order.totalAmount,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      paymentGateway: order.paymentGateway,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
    }));

    return res.status(200).json({
      success: true,
      message: "Buyer orders fetched successfully",
      orders: buyerOrders,
    });
  } catch (error) {
    console.error("Buyer orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch buyer orders",
    });
  }
};

export const downloadBuyerProduct = async (req, res) => {
  try {
    const { orderId, productId } = req.params;
    if (
      !mongoose.isValidObjectId(orderId) ||
      !mongoose.isValidObjectId(productId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid order or product ID.",
      });
    }

    const paidOrder = await Order.exists({
      _id: orderId,
      buyerId: req.user.id,
      paymentStatus: "paid",
      "items.productId": new mongoose.Types.ObjectId(productId),
    });
    if (!paidOrder) {
      return res.status(403).json({
        success: false,
        message: "A verified purchase is required to download this product.",
      });
    }

    const product = await Product.findById(productId).select(
      "+productFileData +productFileName +productFileMimeType +productFileSize"
    );
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }
    if (!Buffer.isBuffer(product.productFileData)) {
      return res.status(410).json({
        success: false,
        message: "This product file is not available for secure download.",
      });
    }

    const trackingResult = await mongoose.connection.db
      .collection("user")
      .updateOne(
        { email: req.user.email },
        {
          $push: {
            recentDownloads: {
              $each: [
                {
                  orderId,
                  productId,
                  productName: product.name,
                  thumbnail: product.thumbnail,
                  downloadedAt: new Date(),
                },
              ],
              $sort: { downloadedAt: -1 },
              $slice: 10,
            },
          },
        }
      );
    if (!trackingResult.matchedCount) {
      throw new Error("Could not record the buyer's download history.");
    }

    const filename = (product.productFileName || "pixelmart-download")
      .replace(/[\\/\0\r\n"]/g, "_")
      .slice(0, 180);
    res.set({
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Content-Length": product.productFileData.length,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });

    return res.status(200).send(product.productFileData);
  } catch (error) {
    console.error("Buyer product download error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to download this product.",
    });
  }
};