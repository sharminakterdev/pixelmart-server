
import mongoose from "mongoose";
import SellerApplication from "../models/SellerApplication.js";

// Submit Seller Application
export const submitSellerApplication = async (req, res) => {
  try {
    const { storeName, description, category, reason } = req.body;

    if (!storeName?.trim() || !description?.trim() || !category || !reason?.trim())
      return res.status(400).json({ success: false, message: "All fields are required." });

    if (!["templates", "graphics", "ebooks", "software", "other"].includes(category))
      return res.status(400).json({ success: false, message: "Invalid product category." });

    const existing = await SellerApplication.findOne({
      userId: req.user.id,
      status: { $in: ["pending", "approved"] },
    });

    if (existing)
      return res.status(409).json({
        success: false,
        message: existing.status === "pending"
          ? "You already have a pending application."
          : "You are already an approved seller.",
      });

    const application = await SellerApplication.create({
      userId: req.user.id,
      userName: req.user.name,
      userEmail: req.user.email,
      storeName: storeName.trim(),
      description: description.trim(),
      category,
      reason: reason.trim(),
    });

    res.status(201).json({
      success: true,
      message: "Seller application submitted successfully.",
      data: application,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Failed to submit application." });
  }
};

// Admin: Get Applications
export const getSellerApplications = async (req, res) => {
  try {
    const applications = await SellerApplication.find().sort({ createdAt: -1 });
    res.json({ success: true, data: applications });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch applications." });
  }
};

// Applicant: Get My Application Status
export const getMySellerApplication = async (req, res) => {
  try {
    const application = await SellerApplication.findOne({
      userId: req.user.id,
    }).sort({ createdAt: -1 });

    if (!application) {
      return res.status(200).json({
        success: true,
        message: "No seller application submitted yet.",
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Application status fetched successfully.",
      data: application,
    });
  } catch (error) {
    console.error("Get seller application error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch application status.",
    });
  }
};

// Admin: Approve or Reject
export const reviewSellerApplication = async (req, res) => {
  try {
    const { status, rejectionReason } = req.body;

    if (!["approved", "rejected"].includes(status))
      return res.status(400).json({ message: "Invalid status." });

    if (status === "rejected" && !rejectionReason?.trim())
      return res.status(400).json({ message: "Rejection reason required." });

    const application = await SellerApplication.findOne({
      _id: req.params.id,
      status: "pending",
    });

    if (!application)
      return res.status(404).json({ message: "Application not found." });

    if (status === "approved") {
      const result = await mongoose.connection.db.collection("user").updateOne(
        {
          email: application.userEmail,
          role: "buyer",
          status: { $ne: "suspended" },
        },
        { $set: { role: "seller" } }
      );

      if (!result.matchedCount)
        return res.status(400).json({ message: "User cannot be approved." });
    }

    application.status = status;
    application.rejectionReason = status === "rejected" ? rejectionReason.trim() : "";
    application.reviewedBy = req.user.id;
    application.reviewedAt = new Date();

    await application.save();

    res.json({
      success: true,
      message: `Application ${status} successfully.`,
      data: application,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to review application." });
  }
};

