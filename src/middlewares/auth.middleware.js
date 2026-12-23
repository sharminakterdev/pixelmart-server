
const verifyToken = async (req, res, next) => {
  try {
    const cookie = req.headers.cookie;
    console.log("Cookie received:", Boolean(cookie));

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

    req.user = {
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      role: data.user.role,
    };

    next();
  } catch (error) {
    console.error("Authentication error:", error.message);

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
  console.log("Current user:", req.user);
  console.log("Current role:", req.user?.role);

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
