
import Order from "../models/Order.js";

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
          (sum, item) => sum + item.price,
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
    const orders = await Order.find()
      .sort({ createdAt: -1 })
      .lean();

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