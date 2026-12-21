import jwt from "jsonwebtoken";
import { MESSAGE_CODES } from "../config/constants.js";
import PlantAdmin from "../models/plantAdmin.js";

export const authMiddleware = (req, res, next) => {
  // Check if the Authorization header is present
  const tokenHeader = req.header("Authorization");

  if (!tokenHeader) {
    return res
      .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
      .json({ message: "Authorization denied, no token provided" });
  }

  // Ensure the token header starts with 'Bearer '
  if (!tokenHeader.startsWith("Bearer ")) {
    return res
      .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
      .json({ message: "Authorization header format is Bearer <token>" });
  }

  // Extract the token from the header
  const token = tokenHeader.split(" ")[1];

  try {
    // Verify the token
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);

    req.user = decoded; // Attach decoded user info to req.user
    next(); // Proceed to the next middleware
  } catch (error) {
    console.log({ "error 1": error.message });
    res.status(400).json({
      status:400,
      message: "Token is expired or invalid, please generate a new token",
      error: error.message
    });
  }
};

export const mainAdminOnly = (req, res, next) => {
  if (req.user?.userType?.toLowerCase() !== "admin") {
    return res.status(403).json({
      status: "error",
      code: 403,
      message: "Forbidden: Main Admin access required",
    });
  }
  next();
};

export const resolveActivePlantAdmin = async (userPayload) => {
  if (!userPayload) return null;
  if (userPayload.plantAdminId) {
    const byId = await PlantAdmin.findById(userPayload.plantAdminId).lean();
    if (byId && byId.status === "Active") return byId;
    return null;
  }
  if (userPayload.userId) {
    const byEmail = await PlantAdmin.findOne({
      email: String(userPayload.userId).toLowerCase(),
    }).lean();
    if (byEmail && byEmail.status === "Active") return byEmail;
  }
  return null;
};

export const adminOrPlantAdminOnly = async (req, res, next) => {
  const role = req.user?.userType?.toLowerCase();
  if (role === "admin") {
    return next();
  }
  if (role === "plant_admin") {
    try {
      const plantAdmin = await resolveActivePlantAdmin(req.user);
      if (!plantAdmin) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: Plant Admin account is inactive or unavailable",
        });
      }
      req.plantAdmin = plantAdmin;
      return next();
    } catch (error) {
      return res.status(500).json({
        status: "error",
        code: 500,
        message: "Failed to verify Plant Admin permissions",
      });
    }
  }
  return res.status(403).json({
    status: "error",
    code: 403,
    message: "Forbidden: Admin access required",
  });
};

export const adminOnly = adminOrPlantAdminOnly;
