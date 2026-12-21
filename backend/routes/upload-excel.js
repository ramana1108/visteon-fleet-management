import express from 'express';
import { uploadMiddleware, uploadSuppliersData, deleteSupplier } from '../controller/admin/admin-controller.js';

const router = express.Router();

const handleMulterUpload = (req, res, next) => {
  uploadMiddleware(req, res, (err) => {
    if (err) {
      console.error("[UploadSuppliers] Multer error:", err.message);
      return res.status(400).json({
        status: "error",
        code: 400,
        message: err.message || "Invalid file upload request.",
      });
    }
    next();
  });
};

router.post('/upload-suppliers-data', handleMulterUpload, uploadSuppliersData);
router.get("/get-all",(req, res) =>{
    res.status(200).json({"message": "get all;"})
})
router.delete('/supplier/delete',deleteSupplier)

export default router;
