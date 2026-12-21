import express from 'express';
import { getUserPhoneNumber,setBinandPallet,getConfiguration } from '../controller/users/user-controller.js';
import { authMiddleware, mainAdminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/user-phone', authMiddleware, getUserPhoneNumber);
router.post('/set/binandpallet', authMiddleware, mainAdminOnly, setBinandPallet);
router.get('/get/configuration', authMiddleware,getConfiguration);

export default router;
