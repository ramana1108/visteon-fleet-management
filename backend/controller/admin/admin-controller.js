import multer from "multer";
import xlsx from "xlsx";
import path from "path";
import User from "../../models/User.js";
import fs from "fs";
import { fileURLToPath } from "url";
import { dirname } from "path";
import PlantAdmin from "../../models/plantAdmin.js";
import SupplierModel from "../../models/supplier.js";
import bcrypt from "bcrypt";
import { sendEmail } from "../../utils/emailService.js";
import { generateEmailTemplate } from "../../utils/generateemailTemplate.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const ALLOWED_EXTENSIONS = new Set([".xls", ".xlsx", ".csv"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const uploadsDir = path.join(__dirname, "../../uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error("Unsupported file format. Please upload .xls, .xlsx, or .csv files."));
    }
    cb(null, true);
  },
});

function generatePassword(length) {
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let password = "";
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * chars.length);
    password += chars[randomIndex];
  }
  return password;
}

const cleanupFile = (targetPath) => {
  if (targetPath && fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch (unlinkErr) {
      console.warn("[UploadSuppliers] Failed to delete temp file:", unlinkErr.message);
    }
  }
};

/**
 * Normalizes flexible spreadsheet column names (e.g. "Email", "Email Address", "Supplier Name", "Phone No")
 * into canonical fields expected by SupplierModel.
 */
const normalizeSupplierRow = (rawRow) => {
  const normalizedMap = {};
  for (const [key, value] of Object.entries(rawRow || {})) {
    const cleanKey = String(key || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
    if (cleanKey) {
      normalizedMap[cleanKey] = value;
    }
  }

  const pickFirst = (...keys) => {
    for (const k of keys) {
      const val = normalizedMap[k];
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        return val;
      }
    }
    return undefined;
  };

  const rawEmail = pickFirst("email", "emailaddress", "supplieremail", "emailid", "mail");
  const email = rawEmail !== undefined ? String(rawEmail).trim().toLowerCase() : "";

  const rawName = pickFirst(
    "name",
    "suppliername",
    "companyname",
    "vendorname",
    "company",
    "supplier"
  );
  const name = rawName !== undefined ? String(rawName).trim() : "";

  const rawPhone = pickFirst(
    "phoneno",
    "phone",
    "phonenumber",
    "mobile",
    "mobileno",
    "contactno",
    "contact"
  );
  let phoneNo;
  let phoneInvalid = false;
  if (rawPhone !== undefined) {
    const digits = String(rawPhone).replace(/[^\d]/g, "");
    if (!digits) {
      phoneInvalid = true;
    } else {
      const parsedNum = Number(digits);
      if (Number.isFinite(parsedNum)) {
        phoneNo = parsedNum;
      } else {
        phoneInvalid = true;
      }
    }
  }

  const rawRegion = pickFirst("region", "location", "city", "state", "address");
  const region = rawRegion !== undefined ? String(rawRegion).trim() : "";

  const rawPassword = pickFirst("password", "pass");
  const password = rawPassword !== undefined ? String(rawPassword).trim() : "";

  return {
    email,
    name,
    phoneNo,
    phoneInvalid,
    region,
    password,
  };
};

export const uploadSuppliersData = async (req, res) => {
  if (!req.file) {
    console.warn("[UploadSuppliers] Rejected request: no file uploaded.");
    return res.status(400).json({
      status: "error",
      code: 400,
      message: "No file uploaded. Please select a .xls, .xlsx, or .csv file.",
    });
  }

  const filePath = req.file.path;
  console.log(`[UploadSuppliers] Processing uploaded file: ${req.file.originalname} (${req.file.size} bytes)`);

  try {
    let workbook;
    try {
      workbook = xlsx.readFile(filePath);
    } catch (parseErr) {
      console.error("[UploadSuppliers] Spreadsheet parse failed:", parseErr.message);
      cleanupFile(filePath);
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Unable to parse the uploaded file. Please ensure it is a valid Excel (.xls, .xlsx) or CSV file.",
      });
    }

    const sheetName = workbook.SheetNames?.[0];
    if (!sheetName) {
      cleanupFile(filePath);
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "The uploaded workbook does not contain any sheets.",
      });
    }

    const sheet = workbook.Sheets[sheetName];
    const rawRows = xlsx.utils.sheet_to_json(sheet, { defval: "" });

    // Ignore trailing completely blank rows in Excel sheets
    const nonEmptyRows = rawRows.filter((row) =>
      Object.values(row || {}).some(
        (val) => val !== undefined && val !== null && String(val).trim() !== ""
      )
    );

    if (nonEmptyRows.length === 0) {
      console.warn("[UploadSuppliers] Rejected empty spreadsheet.");
      cleanupFile(filePath);
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "The uploaded file contains no supplier rows.",
      });
    }

    const seenInFile = new Set();
    const validNewSuppliers = [];
    const reactivatedSuppliers = [];
    const duplicateEmails = [];
    const invalidRows = [];

    for (let idx = 0; idx < nonEmptyRows.length; idx++) {
      const rowNum = idx + 2; // 1-based Excel row assuming header on row 1
      const parsed = normalizeSupplierRow(nonEmptyRows[idx]);

      if (!parsed.email) {
        invalidRows.push(`Row ${rowNum}: Missing required email column/value.`);
        continue;
      }

      if (!EMAIL_REGEX.test(parsed.email)) {
        invalidRows.push(`Row ${rowNum}: Invalid email format '${parsed.email}'.`);
        continue;
      }

      if (parsed.phoneInvalid) {
        invalidRows.push(`Row ${rowNum}: Invalid phone number for '${parsed.email}'.`);
        continue;
      }

      if (seenInFile.has(parsed.email)) {
        duplicateEmails.push(`Email ${parsed.email} is duplicated within the uploaded file.`);
        continue;
      }
      seenInFile.add(parsed.email);

      const [existingSupplier, existingUser, existingPlantAdmin] = await Promise.all([
        SupplierModel.findOne({ email: parsed.email }),
        User.findOne({ email: parsed.email }).lean(),
        PlantAdmin.findOne({ email: parsed.email }).lean(),
      ]);

      if ((existingSupplier && !existingSupplier.is_deleted) || existingUser || existingPlantAdmin) {
        duplicateEmails.push(`Email ${parsed.email} already exists.`);
        continue;
      }

      const plainPassword = parsed.password || generatePassword(10);
      const hashedPassword = await bcrypt.hash(plainPassword, 10);
      const supplierName = parsed.name || parsed.email.split("@")[0];

      if (existingSupplier && existingSupplier.is_deleted) {
        reactivatedSuppliers.push({
          doc: existingSupplier,
          updates: {
            name: supplierName,
            ...(parsed.phoneNo !== undefined ? { phoneNo: parsed.phoneNo } : {}),
            region: parsed.region,
            password: hashedPassword,
            user_type: "supplier",
            is_deleted: false,
          },
          email: parsed.email,
          name: supplierName,
          phoneNo: parsed.phoneNo,
          region: parsed.region,
          plainPassword,
        });
      } else {
        validNewSuppliers.push({
          docData: {
            name: supplierName,
            email: parsed.email,
            ...(parsed.phoneNo !== undefined ? { phoneNo: parsed.phoneNo } : {}),
            region: parsed.region,
            password: hashedPassword,
            user_type: "supplier",
            is_deleted: false,
          },
          plainPassword,
        });
      }
    }

    const totalSavedCandidates = validNewSuppliers.length + reactivatedSuppliers.length;
    if (totalSavedCandidates === 0) {
      cleanupFile(filePath);
      const message =
        invalidRows.length > 0 && duplicateEmails.length === 0
          ? invalidRows[0]
          : duplicateEmails.length > 0 && invalidRows.length === 0
          ? "All supplier records already exist."
          : "No valid supplier records were found to import.";
      console.warn(`[UploadSuppliers] Rejected upload (${message}) | invalid=${invalidRows.length}, duplicates=${duplicateEmails.length}`);
      return res.status(400).json({
        status: "error",
        code: 400,
        message,
        duplicateEmails,
        invalidRows,
        data: null,
      });
    }

    // Export Excel sheet with plaintext initial passwords for admin download/audit
    const newExcelData = [
      ...validNewSuppliers.map((item) => ({
        name: item.docData.name,
        email: item.docData.email,
        phoneNo: item.docData.phoneNo ?? "",
        region: item.docData.region,
        password: item.plainPassword,
      })),
      ...reactivatedSuppliers.map((item) => ({
        name: item.name,
        email: item.email,
        phoneNo: item.phoneNo ?? "",
        region: item.region,
        password: item.plainPassword,
      })),
    ];

    const newExcelSheet = xlsx.utils.json_to_sheet(newExcelData);
    const newWorkbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(newWorkbook, newExcelSheet, "Suppliers with passwords");
    const newFilePath = path.join(__dirname, "../../uploads/suppliers_with_passwords.xlsx");
    xlsx.writeFile(newWorkbook, newFilePath);

    // Persist suppliers into MongoDB
    if (validNewSuppliers.length > 0) {
      await SupplierModel.insertMany(validNewSuppliers.map((s) => s.docData));
    }
    for (const item of reactivatedSuppliers) {
      Object.assign(item.doc, item.updates);
      await item.doc.save();
    }

    const emailTargets = [
      ...validNewSuppliers.map((s) => ({
        email: s.docData.email,
        name: s.docData.name,
        plainPassword: s.plainPassword,
      })),
      ...reactivatedSuppliers.map((s) => ({
        email: s.email,
        name: s.name,
        plainPassword: s.plainPassword,
      })),
    ];

    const addedEmails = emailTargets.map((s) => s.email);

    // Send welcome emails without failing the DB import if external Graph mail service is unavailable
    const emailWarnings = [];
    await Promise.all(
      emailTargets.map(async (supplier) => {
        try {
          const emailContent = generateEmailTemplate(
            supplier.name,
            supplier.plainPassword,
            process.env.LOGINURL || ""
          );
          const mailResult = await sendEmail(
            supplier.email,
            "Welcome to Our Service",
            emailContent
          );
          if (mailResult?.status === "error") {
            emailWarnings.push(`${supplier.email}: ${mailResult.message}`);
          }
        } catch (mailErr) {
          console.warn(`[UploadSuppliers] Email notification failed for ${supplier.email}:`, mailErr.message);
          emailWarnings.push(`${supplier.email}: ${mailErr.message}`);
        }
      })
    );

    cleanupFile(filePath);
    console.log(
      `[UploadSuppliers] Success: added=${addedEmails.length}, duplicates=${duplicateEmails.length}, invalid=${invalidRows.length}`
    );

    return res.status(200).json({
      status: "success",
      code: 200,
      message: `Data added successfully (${addedEmails.length} supplier${addedEmails.length === 1 ? "" : "s"} saved).`,
      addedEmails,
      duplicateEmails,
      invalidRows,
      emailWarnings,
    });
  } catch (error) {
    console.error("[UploadSuppliers] Error processing file:", error);
    cleanupFile(filePath);

    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: error.message,
      });
    }

    if (error.code === 11000) {
      return res.status(400).json({
        status: "error",
        code: 400,
        message: "Duplicate supplier email detected in database.",
      });
    }

    return res.status(500).json({
      status: "error",
      code: 500,
      message: "Internal Server Error while processing supplier upload.",
      error: error.message,
    });
  }
};


export const uploadMiddleware = upload.single("file");



export const deleteSupplier = async (req, res) => {
  const { email } = req.query;

  // Validate input
  if (!email) {
    return res.status(400).json({
      status: "error",
      code: 400,
      message: "Email is required to delete a supplier.",
      data: "None",
    });
  }

  try {
    // Find and delete the supplier
    const deleteSupplier = await SupplierModel.findOne({ email,is_deleted:false });

    if (!deleteSupplier) {
      return res.status(404).json({
        status: "error",
        code: 404,
        message: "Supplier not found.",
        data: "None",
      });
    }

    deleteSupplier.is_deleted=true
    await deleteSupplier.save()

    // Success response
    return res.status(200).json({
      status: "success",
      code: 200,
      message: "Supplier deleted successfully.",
      data: "None",
    });
  } catch (err) {
    // Error handling
    console.error("Error deleting supplier:", err.message);
    return res.status(500).json({
      status: "error",
      code: 500,
      message: "An error occurred while deleting the supplier.",
      data: "None",
    });
  }
};


