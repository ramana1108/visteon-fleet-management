import express from 'express';
import { bookSlot, getAvailableSlots, updateSlot, cancelAppointment, rescheduleAppointment, removeSlot,getSupplierBookedSlots,getAdminBookedSlots,getAdminMonthSlots, getDailySlotBookingOverview, getAllBookingSlotsDataOverviewOnTheBasisOfMonthly, getAllBookingSlotsDataOverviewOnTheBasisOfWeekly, getAllBookingSlotsDataOverviewOnTheBasisOfDaily, sortAdminBookSlot, deleteBookedAppointment, sortSupplierBookSlot, fetchSlotsByDateRange } from '../controller/supplier/book-slot-controller.js';
import { getBlockedSlots, getSupplierCalendarBlockedSlots, createBlockedSlot, updateBlockedSlot, toggleBlockedSlotStatus, deleteBlockedSlot, updateSupplierBookingWindow, revokeSupplierBookingWindow, getMySupplierBookingWindow } from '../controller/admin/block-slot-controller.js';
import {
  listPlantAdmins,
  getPlantAdminDetails,
  createPlantAdmin,
  updatePlantAdmin,
  togglePlantAdminStatus,
  deletePlantAdmin,
  getAllocationDashboardData,
  assignSuppliersToPlantAdmin,
  unassignSuppliers,
  createSupplierWithPassword,
  updateSupplierPassword,
} from '../controller/admin/plant-admin-controller.js';
import {
  getDCReportBySlotId,
  downloadDCReportPdf,
  resendDCReportEmails,
} from '../controller/admin/dc-report-controller.js';
import { authMiddleware, adminOrPlantAdminOnly, mainAdminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

// Route to fetch available appointment slots for supplier booking calendar
router.get('/available-slots', authMiddleware, getAvailableSlots);

// Route to book a slot
router.post('/book-slot', authMiddleware, bookSlot);

// Route to cancel an appointment and release the booked slot
router.post('/book-slot/:slotId/cancel', authMiddleware, cancelAppointment);
router.patch('/book-slot/:slotId/cancel', authMiddleware, cancelAppointment);

// Route to reschedule an appointment (confirms new slot before releasing old slot)
router.post('/book-slot/:slotId/reschedule', authMiddleware, rescheduleAppointment);
router.put('/book-slot/:slotId/reschedule', authMiddleware, rescheduleAppointment);

// Route to update a slot
router.put('/update/book-slot', authMiddleware, updateSlot);

// Route to remove a slot
router.delete('/book-slot/:slotId', authMiddleware, removeSlot);
router.delete('/book-slot', authMiddleware, removeSlot);

router.get('/supplier/bookedslots', authMiddleware, getSupplierBookedSlots);

router.post('/supplier/sort/bookedslots',authMiddleware, sortSupplierBookSlot);

router.get('/admin/bookedslots', authMiddleware, getAdminBookedSlots);

router.post('/admin/sort/bookedslots', authMiddleware,sortAdminBookSlot);

router.get('/get/monthData',authMiddleware, getAdminMonthSlots);

router.post(`/get/daily/slot-booking`,authMiddleware,getDailySlotBookingOverview)

router.get(`/get/monthly-overview/slot-booking`,getAllBookingSlotsDataOverviewOnTheBasisOfMonthly)

router.get(`/get/weekly-overview/slot-booking`,getAllBookingSlotsDataOverviewOnTheBasisOfWeekly)

router.get(`/get/daily-overview/slot-booking`,getAllBookingSlotsDataOverviewOnTheBasisOfDaily)

router.delete('/delete/booked/Appointment', authMiddleware, adminOrPlantAdminOnly, deleteBookedAppointment)

router.get('/get/book-slot/date-range',authMiddleware,fetchSlotsByDateRange)

router.get('/blocked-slots', authMiddleware, getBlockedSlots);

router.get('/blocked-slots/calendar', authMiddleware, getSupplierCalendarBlockedSlots);

router.post('/blocked-slots', authMiddleware, adminOrPlantAdminOnly, createBlockedSlot);

router.put('/blocked-slots/:id', authMiddleware, adminOrPlantAdminOnly, updateBlockedSlot);

router.patch('/blocked-slots/:id/status', authMiddleware, adminOrPlantAdminOnly, toggleBlockedSlotStatus);

router.delete('/blocked-slots/:id', authMiddleware, adminOrPlantAdminOnly, deleteBlockedSlot);

router.put('/suppliers/:id/booking-window', authMiddleware, adminOrPlantAdminOnly, updateSupplierBookingWindow);

router.patch('/suppliers/:id/revoke-booking', authMiddleware, adminOrPlantAdminOnly, revokeSupplierBookingWindow);

router.get('/supplier/booking-window', authMiddleware, getMySupplierBookingWindow);

// Plant Admin management routes (Main Admin only)
router.get('/plant-admins', authMiddleware, mainAdminOnly, listPlantAdmins);
router.get('/plant-admins/:id', authMiddleware, mainAdminOnly, getPlantAdminDetails);
router.post('/plant-admins', authMiddleware, mainAdminOnly, createPlantAdmin);
router.put('/plant-admins/:id', authMiddleware, mainAdminOnly, updatePlantAdmin);
router.patch('/plant-admins/:id/status', authMiddleware, mainAdminOnly, togglePlantAdminStatus);
router.delete('/plant-admins/:id', authMiddleware, mainAdminOnly, deletePlantAdmin);

// Supplier creation & password management routes (Main Admin for all; Plant Admin for allocated suppliers)
router.post('/suppliers', authMiddleware, adminOrPlantAdminOnly, createSupplierWithPassword);
router.patch('/suppliers/:id/password', authMiddleware, adminOrPlantAdminOnly, updateSupplierPassword);
router.put('/suppliers/:id/password', authMiddleware, adminOrPlantAdminOnly, updateSupplierPassword);

// Supplier Allocation management routes (Main Admin only)
router.get('/allocations', authMiddleware, mainAdminOnly, getAllocationDashboardData);
router.post('/allocations/assign', authMiddleware, mainAdminOnly, assignSuppliersToPlantAdmin);
router.post('/allocations/unassign', authMiddleware, mainAdminOnly, unassignSuppliers);

// DC Completion Report routes (role-protected: Main Admin all plants, Plant Admin allocated plant, Supplier own reports)
router.get('/dc-reports/:slotId', authMiddleware, getDCReportBySlotId);
router.get('/dc-reports/:slotId/download', authMiddleware, downloadDCReportPdf);
router.post('/dc-reports/:slotId/resend', authMiddleware, adminOrPlantAdminOnly, resendDCReportEmails);

export default router;

