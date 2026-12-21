import express from "express";
import mongoose from "mongoose";
import connectDb from "./config/db.js";
import dotenv from "dotenv";
import cors from "cors";
import jwt from "jsonwebtoken"; // Import jwt to handle token verification
import User from './models/User.js';  // Ensure the User model is imported correctly
import { getAccessToken, LoginUser } from "./controller/users/user-controller.js";
import uploadSuppliersRoute from "./routes/upload-excel.js";
import getPhoneNumber from "./routes/get-phone-number.js";
import bookSlotRoute from "./routes/book-slot-route.js";
import Supplier from './models/supplier.js';
import SupplierAllocation from './models/supplierAllocation.js';
import SlotModel from "./models/appointment.js";
import { attachDCReportsToSlots } from "./controller/admin/dc-report-controller.js";
import { verifyEmailTransport } from "./utils/emailService.js";
import { ensureSlotBookingIndexes } from "./utils/slotTransaction.js";
import {
  authMiddleware,
  adminOrPlantAdminOnly,
  resolveActivePlantAdmin,
} from "./middleware/authMiddleware.js";


dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
app.use(cors());
app.use(express.json());

// Middleware to authenticate and extract email from JWT
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (token == null) return res.sendStatus(401); // If no token, unauthorized

  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, user) => {
    if (err) return res.sendStatus(403); // If token is invalid, forbidden
    req.user = user; // Attach user info to request
    next(); // Proceed to the next middleware or route handler
  });
};

app.get("/", (req, res) => {
  res.send(`
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh;">
        <h1>Welcome to IEC</h1>
      </div>
    `);
});

app.get("/health-check", (req, res) => {
  res.send(`
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh;">
        <h1>Server is healthy</h1>
      </div>
    `);
});

app.get("/api/health", async (req, res) => {
  const readyState = mongoose.connection?.readyState ?? 0;
  const dbName = mongoose.connection?.db?.databaseName || null;
  let userCollections = null;
  if (readyState === 1 && mongoose.connection?.db) {
    try {
      const db = mongoose.connection.db;
      const [
        admins,
        plantAdmins,
        suppliers,
        supplierAllocations,
        bookedSlots,
        dcReports,
        configuration,
      ] = await Promise.all([
        db.collection("users").countDocuments(),
        db.collection("plant_admins").countDocuments(),
        db.collection("suppliers").countDocuments(),
        db.collection("supplier_allocations").countDocuments(),
        db.collection("bookedslots").countDocuments(),
        db.collection("dc_reports").countDocuments(),
        db.collection("Configuration").countDocuments(),
      ]);
      userCollections = {
        admins,
        plantAdmins,
        suppliers,
        supplierAllocations,
        bookedSlots,
        dcReports,
        configuration,
      };
    } catch {
      userCollections = null;
    }
  }
  res.status(readyState === 1 ? 200 : 503).json({
    status: readyState === 1 ? "healthy" : "degraded",
    dbConnected: readyState === 1,
    database: dbName,
    counts: userCollections,
  });
});


// Route to Get Suppliers with Serial Numbers (scoped to allocated suppliers for Plant Admins)
app.get("/api/suppliers", authMiddleware, adminOrPlantAdminOnly, async (req, res) => {
  try {
    // Get page and limit from query parameters, set default values if not provided
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    // Calculate the starting index for fetching documents
    const skip = (page - 1) * limit;

    const filter = { is_deleted: false };
    if (req.plantAdmin) {
      const allocatedSupplierIds = await SupplierAllocation.find({
        admin_id: req.plantAdmin._id,
        allocation_status: "Active",
      }).distinct("supplier_id");
      filter._id = { $in: allocatedSupplierIds };
    }

    // Fetch the suppliers with pagination, selecting required fields cleanly (omit raw password hash)
    const rawSuppliers = await Supplier.find(
      filter,
      'name email phoneNo region bookingWindow password'
    )
      .skip(skip)
      .limit(limit)
      .lean();

    // Fetch the total number of suppliers for pagination info
    const totalSuppliers = await Supplier.countDocuments(filter);

    // Map suppliers to include serial number & boolean hasPassword flag (never expose password hash)
    const suppliersWithSerialNo = rawSuppliers.map(({ password, ...supplier }, index) => ({
      srNo: skip + index + 1, // Serial number based on the current page
      ...supplier,
      hasPassword: Boolean(password),
    }));
    console.log(suppliersWithSerialNo,"supplier")
    // Send response with supplier data and pagination details
    res.json({
      message: "Supplier list fetched successfully",
      count: suppliersWithSerialNo.length,
      total: totalSuppliers,
      currentPage: page,
      totalPages: Math.ceil(totalSuppliers / limit),
      suppliers: suppliersWithSerialNo
    });
  } catch (error) {
    console.error("Error fetching suppliers:", error);
    res.status(500).json({ message: "Error fetching suppliers", error });
  }
});




// Token generation route
app.post("/api/token", getAccessToken);

// Phone number route
app.use("/api", getPhoneNumber);

// Upload suppliers route
app.use("/api", uploadSuppliersRoute);

// User login route
app.post("/user/login", LoginUser);


// GET route to query booked slots by date
app.get('/api/book-slots', authMiddleware, async (req, res) => {
  const { date, doc_type, warehouse } = req.query; // Extract date, doc_type, and warehouse from query parameters

  if (!date) {
    return res.status(400).json({ message: "Date is required" });
  }

  try {
    // Create a dynamic query object based on provided parameters
    const query = { startDate: date };
    if (req.query.includeCancelled !== "true") {
      query.status = { $ne: "Cancelled" };
    }
    if (doc_type) {
      query.doc_type = doc_type;
    }
    if (warehouse) {
      query.warehouse = warehouse;
    }

    if (req.user?.userType?.toLowerCase() === "plant_admin") {
      const plantAdmin = await resolveActivePlantAdmin(req.user);
      if (!plantAdmin) {
        return res.status(403).json({ message: "Plant Admin account is inactive" });
      }
      const allocs = await SupplierAllocation.find({
        admin_id: plantAdmin._id,
        allocation_status: "Active",
      })
        .populate("supplier_id", "email is_deleted")
        .lean();
      const allowedEmails = allocs
        .filter((a) => a.supplier_id && !a.supplier_id.is_deleted)
        .map((a) => a.supplier_id.email.toLowerCase());
      query.email = { $in: allowedEmails };
    }

    // Count of slots with "Completed" status
    const completedCount = await SlotModel.countDocuments({ ...query, status: "GRN Completed" });

    // Count of slots with "No Show" status
    const noShowCount = await SlotModel.countDocuments({ ...query, status: "No Show" });

    // Total count of slots for the given date (and doc_type if provided)
    const totalCount = await SlotModel.countDocuments(query);

    // Fetch all booked slots for the given date (and doc_type if provided)
    let bookedSlots = await SlotModel.find(query);

    const convertTo24HourFormat = (time) => {
      if (!time) return "";
      const [hours, minutes] = time.split(/[:\s]/);
      let hour = parseInt(hours, 10);
      const modifier = time.includes("PM") ? "PM" : "AM";

      if (modifier === "PM" && hour !== 12) hour += 12;
      if (modifier === "AM" && hour === 12) hour = 0;

      return `${hour.toString().padStart(2, "0")}:${minutes}`;
    };

    // Define status sorting order
    const statusOrder = [
      "Shipment In Transit",
      "Gate Entry In Progress",
      "GRN Completed",
      "No Show"
    ];

    // Group by status first
    const groupedByStatus = bookedSlots.reduce((acc, slot) => {
      if (!acc[slot.status]) acc[slot.status] = [];
      acc[slot.status].push(slot);
      return acc;
    }, {});

    // Sort each status group by start_time
    for (const status in groupedByStatus) {
      groupedByStatus[status].sort((a, b) => {
        const timeA = convertTo24HourFormat(a.startTime);
        const timeB = convertTo24HourFormat(b.startTime);
        return timeA.localeCompare(timeB);
      });
    }

    // Merge sorted groups in the correct order
    let sortedSlots = [];
    statusOrder.forEach((status) => {
      if (groupedByStatus[status]) {
        sortedSlots = [...sortedSlots, ...groupedByStatus[status]];
      }
    });

    const enrichedSlots = await attachDCReportsToSlots(
      sortedSlots,
      req.user?.userType
    );

    res.status(200).json({
      completedCount,
      noShowCount,
      totalCount,
      bookedSlots: enrichedSlots // Include sorted booked slots data
    });
  } catch (error) {
    console.error("Error fetching booked slots:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});




// Book slot route
app.use("/api", bookSlotRoute); // Ensure this is correct

// Start HTTP server only after MongoDB connection and indexes are verified
const startServer = async () => {
  await connectDb();
  await ensureSlotBookingIndexes();

  const server = app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    verifyEmailTransport();
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `Port ${PORT} is already in use. Another backend instance or process may already be running on port ${PORT}. Stop the existing process before starting a new instance.`
      );
      process.exit(1);
    }
    console.error("Server failed to start:", err);
    process.exit(1);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};

startServer();
