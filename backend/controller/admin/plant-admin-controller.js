import mongoose from "mongoose";
import bcrypt from "bcrypt";
import PlantAdmin from "../../models/plantAdmin.js";
import SupplierAllocation from "../../models/supplierAllocation.js";
import SupplierModel from "../../models/supplier.js";
import User from "../../models/User.js";
import SlotModel from "../../models/appointment.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sanitizePlantAdmin = (doc, assignedSuppliersCount = 0) => {
  const plain = doc.toObject ? doc.toObject() : doc;
  const { password_hash, __v, ...rest } = plain;
  return {
    ...rest,
    assignedSuppliersCount,
  };
};

const formatSupplierCode = (id) =>
  `SUP-${String(id).slice(-6).toUpperCase()}`;

const generateNextAdminId = async () => {
  const existing = await PlantAdmin.find({}, "admin_id").lean();
  let maxNum = 0;
  for (const row of existing) {
    const match = /^PA-(\d+)$/i.exec(row.admin_id || "");
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PA-${String(maxNum + 1).padStart(3, "0")}`;
};

const getNextAllocationCounter = async () => {
  const existing = await SupplierAllocation.find({}, "allocation_id").lean();
  let maxNum = 0;
  for (const row of existing) {
    const match = /^ALLOC-(\d+)$/i.exec(row.allocation_id || "");
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
};

const getActiveAllocationCountsByAdmin = async () => {
  const activeSuppliers = await SupplierModel.find({ is_deleted: false }, "_id").lean();
  const validSupplierSet = new Set(activeSuppliers.map((s) => String(s._id)));
  const activeAllocs = await SupplierAllocation.find(
    { allocation_status: "Active" },
    "admin_id supplier_id"
  ).lean();

  const countMap = new Map();
  for (const alloc of activeAllocs) {
    if (!validSupplierSet.has(String(alloc.supplier_id))) continue;
    const key = String(alloc.admin_id);
    countMap.set(key, (countMap.get(key) || 0) + 1);
  }
  return countMap;
};

export const listPlantAdmins = async (req, res) => {
  try {
    const [admins, countMap] = await Promise.all([
      PlantAdmin.find({}).select("-password_hash").sort({ created_at: -1 }).lean(),
      getActiveAllocationCountsByAdmin(),
    ]);

    const enriched = admins.map((a) =>
      sanitizePlantAdmin(a, countMap.get(String(a._id)) || 0)
    );

    const activeAdmins = enriched.filter((a) => a.status === "Active").length;

    return res.status(200).json({
      status: "success",
      code: 200,
      plantAdmins: enriched,
      summary: {
        totalPlantAdmins: enriched.length,
        activeAdmins,
      },
    });
  } catch (error) {
    console.error("Error fetching Plant Admins:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch Plant Admins",
      error: error.message,
    });
  }
};

export const getPlantAdminDetails = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid Plant Admin ID" });
    }

    const admin = await PlantAdmin.findById(id).select("-password_hash").lean();
    if (!admin) {
      return res.status(404).json({ status: "error", code: 404, message: "Plant Admin not found" });
    }

    const activeAllocs = await SupplierAllocation.find({
      admin_id: id,
      allocation_status: "Active",
    })
      .populate("supplier_id", "name email phoneNo region is_deleted bookingWindow")
      .sort({ assigned_at: -1 })
      .lean();

    const allocatedSuppliers = activeAllocs
      .filter((a) => a.supplier_id && !a.supplier_id.is_deleted)
      .map((a) => ({
        allocation_id: a.allocation_id,
        assigned_at: a.assigned_at,
        _id: a.supplier_id._id,
        supplierCode: formatSupplierCode(a.supplier_id._id),
        name: a.supplier_id.name,
        email: a.supplier_id.email,
        phoneNo: a.supplier_id.phoneNo,
        region: a.supplier_id.region,
      }));

    return res.status(200).json({
      status: "success",
      code: 200,
      plantAdmin: sanitizePlantAdmin(admin, allocatedSuppliers.length),
      allocatedSuppliers,
    });
  } catch (error) {
    console.error("Error fetching Plant Admin details:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to fetch Plant Admin details",
      error: error.message,
    });
  }
};

export const createPlantAdmin = async (req, res) => {
  try {
    const {
      admin_name,
      email,
      phone = "",
      username,
      password,
      confirm_password,
      plant_dock_name,
      status = "Active",
    } = req.body;

    const cleanName = typeof admin_name === "string" ? admin_name.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPhone = phone !== undefined && phone !== null ? String(phone).trim() : "";
    const cleanUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
    const cleanDock = typeof plant_dock_name === "string" ? plant_dock_name.trim() : "";

    if (!cleanName || !cleanEmail || !cleanUsername || !password || !confirm_password || !cleanDock) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Admin Name, Email, Username, Password, Confirm Password, and Plant / Dock Name are required.",
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please provide a valid Email Address.",
      });
    }

    if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Username must be at least 3 characters without spaces.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password must be at least 6 characters long.",
      });
    }

    if (password !== confirm_password) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password and Confirm Password do not match.",
      });
    }

    if (status !== "Active" && status !== "Inactive") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Admin Status must be Active or Inactive.",
      });
    }

    const [dupAdmin, dupUser, dupSupplier] = await Promise.all([
      PlantAdmin.findOne({
        $or: [{ email: cleanEmail }, { username: cleanUsername }],
      }).lean(),
      User.findOne({ email: cleanEmail }).lean(),
      SupplierModel.findOne({ email: cleanEmail, is_deleted: false }).lean(),
    ]);

    if (dupAdmin) {
      const conflictField =
        dupAdmin.email === cleanEmail ? "Email address" : "Username";
      return res.status(409).json({
        status: "error",
        code: 409,
        message: `${conflictField} is already in use by another Plant Admin.`,
      });
    }

    if (dupUser || dupSupplier) {
      return res.status(409).json({
        status: "error",
        code: 409,
        message: "Email address is already registered in the system.",
      });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const admin_id = await generateNextAdminId();

    const created = await PlantAdmin.create({
      admin_id,
      admin_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      username: cleanUsername,
      password_hash,
      plant_dock_name: cleanDock,
      status,
      created_by: req.user?.userId || "",
    });

    return res.status(201).json({
      status: "success",
      code: 201,
      message: "Plant Admin created successfully",
      plantAdmin: sanitizePlantAdmin(created, 0),
    });
  } catch (error) {
    console.error("Error creating Plant Admin:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to create Plant Admin",
      error: error.message,
    });
  }
};

export const updatePlantAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid Plant Admin ID" });
    }

    const existing = await PlantAdmin.findById(id);
    if (!existing) {
      return res.status(404).json({ status: "error", code: 404, message: "Plant Admin not found" });
    }

    const {
      admin_name,
      email,
      phone,
      username,
      plant_dock_name,
      status,
      password,
      confirm_password,
    } = req.body;

    const cleanName = typeof admin_name === "string" ? admin_name.trim() : existing.admin_name;
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : existing.email;
    const cleanPhone = phone !== undefined && phone !== null ? String(phone).trim() : existing.phone;
    const cleanUsername = typeof username === "string" ? username.trim().toLowerCase() : existing.username;
    const cleanDock = typeof plant_dock_name === "string" ? plant_dock_name.trim() : existing.plant_dock_name;
    const nextStatus = status || existing.status;

    if (!cleanName || !cleanEmail || !cleanUsername || !cleanDock) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Admin Name, Email, Username, and Plant / Dock Name are required.",
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please provide a valid Email Address.",
      });
    }

    if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Username must be at least 3 characters without spaces.",
      });
    }

    if (nextStatus !== "Active" && nextStatus !== "Inactive") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Admin Status must be Active or Inactive.",
      });
    }

    const [dupAdmin, dupUser, dupSupplier] = await Promise.all([
      PlantAdmin.findOne({
        _id: { $ne: id },
        $or: [{ email: cleanEmail }, { username: cleanUsername }],
      }).lean(),
      User.findOne({ email: cleanEmail }).lean(),
      SupplierModel.findOne({ email: cleanEmail, is_deleted: false }).lean(),
    ]);

    if (dupAdmin) {
      const conflictField =
        dupAdmin.email === cleanEmail ? "Email address" : "Username";
      return res.status(409).json({
        status: "error",
        code: 409,
        message: `${conflictField} is already in use by another Plant Admin.`,
      });
    }

    if (dupUser || dupSupplier) {
      return res.status(409).json({
        status: "error",
        code: 409,
        message: "Email address is already registered in the system.",
      });
    }

    if (password || confirm_password) {
      if (String(password || "").length < 6) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "New password must be at least 6 characters long.",
        });
      }
      if (password !== confirm_password) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Password and Confirm Password do not match.",
        });
      }
      existing.password_hash = await bcrypt.hash(password, 10);
    }

    existing.admin_name = cleanName;
    existing.email = cleanEmail;
    existing.phone = cleanPhone;
    existing.username = cleanUsername;
    existing.plant_dock_name = cleanDock;
    existing.status = nextStatus;

    const updated = await existing.save();
    const countMap = await getActiveAllocationCountsByAdmin();

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Plant Admin updated successfully",
      plantAdmin: sanitizePlantAdmin(updated, countMap.get(String(updated._id)) || 0),
    });
  } catch (error) {
    console.error("Error updating Plant Admin:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to update Plant Admin",
      error: error.message,
    });
  }
};

export const togglePlantAdminStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid Plant Admin ID" });
    }

    const existing = await PlantAdmin.findById(id);
    if (!existing) {
      return res.status(404).json({ status: "error", code: 404, message: "Plant Admin not found" });
    }

    const requested = req.body?.status;
    existing.status =
      requested === "Active" || requested === "Inactive"
        ? requested
        : existing.status === "Active"
        ? "Inactive"
        : "Active";

    const updated = await existing.save();
    const countMap = await getActiveAllocationCountsByAdmin();

    return res.status(200).json({
      status: "success",
      code: 200,
      message: `Plant Admin ${updated.status === "Active" ? "activated" : "deactivated"} successfully`,
      plantAdmin: sanitizePlantAdmin(updated, countMap.get(String(updated._id)) || 0),
    });
  } catch (error) {
    console.error("Error toggling Plant Admin status:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to update Plant Admin status",
      error: error.message,
    });
  }
};

export const deletePlantAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: "error", code: 400, message: "Invalid Plant Admin ID" });
    }

    const existing = await PlantAdmin.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ status: "error", code: 404, message: "Plant Admin not found" });
    }

    const activeAllocs = await SupplierAllocation.find({
      admin_id: id,
      allocation_status: "Active",
    })
      .populate("supplier_id", "email is_deleted")
      .lean();

    const validActiveAllocs = activeAllocs.filter(
      (a) => a.supplier_id && !a.supplier_id.is_deleted
    );

    if (validActiveAllocs.length > 0) {
      const assignedEmails = validActiveAllocs.map((a) => a.supplier_id.email.toLowerCase());
      const activeBookingsCount = await SlotModel.countDocuments({
        email: { $in: assignedEmails },
        status: { $in: ["Shipment In Transit", "Gate Entry In Progress"] },
      });

      return res.status(409).json({
        status: "error",
        code: 409,
        message: `Cannot delete Plant Admin: ${validActiveAllocs.length} supplier(s) are currently allocated${
          activeBookingsCount > 0 ? ` with ${activeBookingsCount} active booking record(s)` : ""
        }. Transfer or unassign them first.`,
      });
    }

    await PlantAdmin.findByIdAndDelete(id);

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Plant Admin deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting Plant Admin:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to delete Plant Admin",
      error: error.message,
    });
  }
};

// ---------------- Supplier Allocation Management ----------------

export const getAllocationDashboardData = async (req, res) => {
  try {
    const [suppliers, admins, activeAllocs] = await Promise.all([
      SupplierModel.find({ is_deleted: false }, "name email phoneNo region bookingWindow password")
        .sort({ _id: -1 })
        .lean(),
      PlantAdmin.find({}).select("-password_hash").sort({ admin_name: 1 }).lean(),
      SupplierAllocation.find({ allocation_status: "Active" })
        .populate("admin_id", "admin_id admin_name email plant_dock_name status")
        .lean(),
    ]);

    const allocBySupplierId = new Map();
    const validSupplierIds = new Set(suppliers.map((s) => String(s._id)));
    const countByAdminId = new Map();

    for (const alloc of activeAllocs) {
      const supKey = String(alloc.supplier_id);
      if (!validSupplierIds.has(supKey)) continue;
      allocBySupplierId.set(supKey, alloc);
      if (alloc.admin_id) {
        const admKey = String(alloc.admin_id._id || alloc.admin_id);
        countByAdminId.set(admKey, (countByAdminId.get(admKey) || 0) + 1);
      }
    }

    const enrichedSuppliers = suppliers.map((s) => {
      const activeAlloc = allocBySupplierId.get(String(s._id));
      const adminDoc = activeAlloc?.admin_id || null;
      const isAssigned = Boolean(adminDoc);
      return {
        _id: s._id,
        supplierCode: formatSupplierCode(s._id),
        name: s.name || "Unnamed Supplier",
        contactPerson: s.region ? s.region : s.name || "-",
        email: s.email,
        phoneNo: s.phoneNo || "",
        region: s.region || "",
        hasPassword: Boolean(s.password),
        allocationStatus: isAssigned ? "Assigned" : "Unassigned",
        assignedAt: activeAlloc?.assigned_at || null,
        assignedAdmin: adminDoc
          ? {
              _id: adminDoc._id,
              admin_id: adminDoc.admin_id,
              admin_name: adminDoc.admin_name,
              email: adminDoc.email,
              plant_dock_name: adminDoc.plant_dock_name,
              status: adminDoc.status,
            }
          : null,
      };
    });

    const enrichedAdmins = admins.map((a) =>
      sanitizePlantAdmin(a, countByAdminId.get(String(a._id)) || 0)
    );

    const assignedSuppliers = enrichedSuppliers.filter(
      (s) => s.allocationStatus === "Assigned"
    ).length;

    const stats = {
      totalSuppliers: enrichedSuppliers.length,
      assignedSuppliers,
      unassignedSuppliers: enrichedSuppliers.length - assignedSuppliers,
      totalPlantAdmins: enrichedAdmins.length,
      activeAdmins: enrichedAdmins.filter((a) => a.status === "Active").length,
    };

    return res.status(200).json({
      status: "success",
      code: 200,
      stats,
      suppliers: enrichedSuppliers,
      plantAdmins: enrichedAdmins,
    });
  } catch (error) {
    console.error("Error fetching allocation dashboard data:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to load supplier allocation data",
      error: error.message,
    });
  }
};

export const assignSuppliersToPlantAdmin = async (req, res) => {
  try {
    const { adminId, supplierIds } = req.body;

    if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please select a valid Plant Admin.",
      });
    }

    if (!Array.isArray(supplierIds) || supplierIds.length === 0) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please select at least one supplier.",
      });
    }

    const cleanSupplierIds = [...new Set(supplierIds.map(String))].filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    if (cleanSupplierIds.length === 0) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "No valid supplier IDs provided.",
      });
    }

    const targetAdmin = await PlantAdmin.findById(adminId).lean();
    if (!targetAdmin) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Selected Plant Admin not found.",
      });
    }

    if (targetAdmin.status !== "Active") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Inactive Plant Admins cannot manage suppliers. Activate the admin first.",
      });
    }

    const validSuppliers = await SupplierModel.find(
      { _id: { $in: cleanSupplierIds }, is_deleted: false },
      "_id name"
    ).lean();

    if (validSuppliers.length === 0) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "No active suppliers matched the selection.",
      });
    }

    let nextCounter = await getNextAllocationCounter();
    let assignedCount = 0;
    let transferredCount = 0;
    const now = new Date();
    const assignedBy = req.user?.userId || "admin";

    for (const sup of validSuppliers) {
      const currentActive = await SupplierAllocation.findOne({
        supplier_id: sup._id,
        allocation_status: "Active",
      });

      if (currentActive) {
        if (String(currentActive.admin_id) === String(targetAdmin._id)) {
          // Already assigned to the selected Plant Admin
          continue;
        }
        currentActive.allocation_status = "Transferred";
        currentActive.unassigned_at = now;
        currentActive.unassigned_by = assignedBy;
        await currentActive.save();
        transferredCount += 1;
      } else {
        assignedCount += 1;
      }

      const allocation_id = `ALLOC-${String(nextCounter).padStart(4, "0")}`;
      nextCounter += 1;

      await SupplierAllocation.create({
        allocation_id,
        supplier_id: sup._id,
        admin_id: targetAdmin._id,
        assigned_at: now,
        assigned_by: assignedBy,
        allocation_status: "Active",
      });
    }

    return res.status(200).json({
      status: "success",
      code: 200,
      message: `${assignedCount + transferredCount} supplier(s) allocated to ${targetAdmin.admin_name} (${targetAdmin.plant_dock_name}).`,
      assignedCount,
      transferredCount,
    });
  } catch (error) {
    console.error("Error assigning suppliers:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to assign suppliers to Plant Admin",
      error: error.message,
    });
  }
};

export const unassignSuppliers = async (req, res) => {
  try {
    const { supplierIds } = req.body;
    if (!Array.isArray(supplierIds) || supplierIds.length === 0) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please select at least one supplier to unassign.",
      });
    }

    const validIds = [...new Set(supplierIds.map(String))].filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    if (validIds.length === 0) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "No valid supplier IDs provided.",
      });
    }

    const now = new Date();
    const unassignedBy = req.user?.userId || "admin";

    const result = await SupplierAllocation.updateMany(
      {
        supplier_id: { $in: validIds },
        allocation_status: "Active",
      },
      {
        $set: {
          allocation_status: "Unassigned",
          unassigned_at: now,
          unassigned_by: unassignedBy,
        },
      }
    );

    return res.status(200).json({
      status: "success",
      code: 200,
      message: `${result.modifiedCount} supplier(s) unassigned successfully.`,
      unassignedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Error unassigning suppliers:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to unassign suppliers",
      error: error.message,
    });
  }
};

// ---------------- Supplier Creation & Password Management ----------------

export const createSupplierWithPassword = async (req, res) => {
  try {
    const {
      name,
      email,
      phoneNo = "",
      region = "",
      password,
      confirm_password,
      assignToAdminId = null,
    } = req.body;

    const cleanName = typeof name === "string" ? name.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanRegion = typeof region === "string" ? region.trim() : "";

    if (!cleanName || !cleanEmail || !password || !confirm_password) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Supplier Name, Email Address, Password, and Confirm Password are required.",
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Please provide a valid Email Address.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password must be at least 6 characters long.",
      });
    }

    if (password !== confirm_password) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password and Confirm Password do not match.",
      });
    }

    let parsedPhone;
    if (phoneNo !== undefined && phoneNo !== null && String(phoneNo).trim() !== "") {
      const digits = String(phoneNo).replace(/[^\d]/g, "");
      if (!digits || !Number.isFinite(Number(digits))) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Phone Number must contain valid digits.",
        });
      }
      parsedPhone = Number(digits);
    }

    const [existingSupplier, existingUser, existingPlantAdmin] = await Promise.all([
      SupplierModel.findOne({ email: cleanEmail }),
      User.findOne({ email: cleanEmail }).lean(),
      PlantAdmin.findOne({ email: cleanEmail }).lean(),
    ]);

    if ((existingSupplier && !existingSupplier.is_deleted) || existingUser || existingPlantAdmin) {
      return res.status(409).json({
        status: "error",
        code: 409,
        message: "A user or supplier with this email address already exists.",
      });
    }

    // Resolve optional target Plant Admin allocation cleanly before saving
    let targetPlantAdmin = null;
    if (req.plantAdmin) {
      targetPlantAdmin = req.plantAdmin;
    } else if (assignToAdminId) {
      if (!mongoose.Types.ObjectId.isValid(assignToAdminId)) {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Invalid Plant Admin ID selected for allocation.",
        });
      }
      targetPlantAdmin = await PlantAdmin.findById(assignToAdminId).lean();
      if (!targetPlantAdmin || targetPlantAdmin.status !== "Active") {
        return res.status(400).json({
          status: "error",
          code: 400,
          message: "Selected Plant Admin must exist and be Active.",
        });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    let savedSupplier;

    if (existingSupplier && existingSupplier.is_deleted) {
      existingSupplier.name = cleanName;
      if (parsedPhone !== undefined) existingSupplier.phoneNo = parsedPhone;
      existingSupplier.region = cleanRegion;
      existingSupplier.password = hashedPassword;
      existingSupplier.user_type = "supplier";
      existingSupplier.is_deleted = false;
      savedSupplier = await existingSupplier.save();
    } else {
      savedSupplier = await SupplierModel.create({
        name: cleanName,
        email: cleanEmail,
        ...(parsedPhone !== undefined ? { phoneNo: parsedPhone } : {}),
        region: cleanRegion,
        password: hashedPassword,
        user_type: "supplier",
        is_deleted: false,
      });
    }

    if (targetPlantAdmin) {
      await SupplierAllocation.updateMany(
        { supplier_id: savedSupplier._id, allocation_status: "Active" },
        {
          $set: {
            allocation_status: "Transferred",
            unassigned_at: new Date(),
            unassigned_by: req.user?.userId || "admin",
          },
        }
      );
      const nextCounter = await getNextAllocationCounter();
      await SupplierAllocation.create({
        allocation_id: `ALLOC-${String(nextCounter).padStart(4, "0")}`,
        supplier_id: savedSupplier._id,
        admin_id: targetPlantAdmin._id,
        assigned_at: new Date(),
        assigned_by: req.user?.userId || "admin",
        allocation_status: "Active",
      });
    }

    return res.status(201).json({
      status: "success",
      code: 201,
      message: "Supplier created and login password configured successfully.",
      supplier: {
        _id: savedSupplier._id,
        supplierCode: formatSupplierCode(savedSupplier._id),
        name: savedSupplier.name,
        email: savedSupplier.email,
        phoneNo: savedSupplier.phoneNo || "",
        region: savedSupplier.region || "",
        hasPassword: true,
        bookingWindow: savedSupplier.bookingWindow,
      },
    });
  } catch (error) {
    console.error("Error creating supplier with password:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to create supplier",
      error: error.message,
    });
  }
};

export const updateSupplierPassword = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Invalid supplier ID.",
      });
    }

    if (req.plantAdmin) {
      const hasAlloc = await SupplierAllocation.findOne({
        supplier_id: id,
        admin_id: req.plantAdmin._id,
        allocation_status: "Active",
      }).lean();
      if (!hasAlloc) {
        return res.status(403).json({
          status: "error",
          code: 403,
          message: "Forbidden: You can only configure passwords for suppliers allocated to your plant.",
        });
      }
    }

    const { password, confirm_password } = req.body;
    if (!password || !confirm_password) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password and Confirm Password are required.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password must be at least 6 characters long.",
      });
    }

    if (password !== confirm_password) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Password and Confirm Password do not match.",
      });
    }

    const supplier = await SupplierModel.findOne({ _id: id, is_deleted: false });
    if (!supplier) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Supplier not found.",
      });
    }

    supplier.password = await bcrypt.hash(password, 10);
    await supplier.save();

    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Supplier login password updated successfully.",
      supplier: {
        _id: supplier._id,
        name: supplier.name,
        email: supplier.email,
        hasPassword: true,
      },
    });
  } catch (error) {
    console.error("Error updating supplier password:", error);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Failed to update supplier password",
      error: error.message,
    });
  }
};
