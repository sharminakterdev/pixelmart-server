
import mongoose from "mongoose";

const verifyToken = async (req, res, next) => {
  try {
    const cookie = req.headers.cookie;

    if (!cookie) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Please login first.",
      });
    }

    const response = await fetch(
      `${process.env.BETTER_AUTH_URL}/api/auth/get-session`,
      {
        method: "GET",
        headers: { cookie },
      }
    );

    if (!response.ok) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session.",
      });
    }

    const data = await response.json();

    if (!data?.session || !data?.user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session.",
      });
    }

    const usersCollection = mongoose.connection.db.collection("user");

    // Find user using unique email
    const dbUser = await usersCollection.findOne(
      { email: data.user.email },
      {
        projection: {
          status: 1,
          role: 1,
          name: 1,
          email: 1,
        },
      }
    );

    if (!dbUser) {
      console.log("User not found:", data.user.email);

      return res.status(401).json({
        success: false,
        message: "User account not found.",
      });
    }

    if (dbUser.status === "suspended") {
      return res.status(403).json({
        success: false,
        message: "Your account has been suspended.",
      });
    }

    req.user = {
      id: data.user.id,
      email: data.user.email,
      name: dbUser.name || data.user.name,
      role: dbUser.role || data.user.role,
      status: dbUser.status || "active",
    };

    next();
  } catch (error) {
    console.error("Authentication error:", error);

    return res.status(500).json({
      success: false,
      message: "Authentication service error.",
    });
  }
};

const verifyAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Admin only.",
    });
  }

  next();
};

const verifySeller = (req, res, next) => {
  if (req.user?.role !== "seller") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Seller only.",
    });
  }

  next();
};

const verifyBuyer = (req, res, next) => {
  if (req.user?.role !== "buyer") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Buyer only.",
    });
  }

  next();
};

export {
  verifyToken,
  verifyAdmin,
  verifySeller,
  verifyBuyer,
};
