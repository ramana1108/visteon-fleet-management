import mongoose from 'mongoose';

const slotSchema = new mongoose.Schema({
    slotId: { type: String, unique: true, required: true },
    email: { type: String, default: "" },
    status: { type: String, default: "pending" }, // Default status is set to 'pending'
    bin: { type: Number, default: 0 },
    pallet: { type: Number, default: 0 },
    vehicleNumber:{type:String},
    vehicleType:{type:String},
    vehicleMode:{type:String},
    startDate: { type: Date, required: true },
    endTime: { type: String, default: null },
    startTime: { type: String, required: true },
    actualStartTime: { type: String, default: null },
    actualEndTime: { type: String, default: null },
    supplierName: { type: String, default: null },
    supplierDescription: { type: String, default: null },
    warehouse: { type: String, default: null },
    doc_type:{type:String,default:null},
    startToActualStartDiff: { type: Number, default: null }, // Difference in minutes from startTime to actualStartTime
    endToActualEndDiff: { type: Number, default: null }, // Difference in minutes from endTime to actualEndTime
    isActiveBooking: { type: Boolean, default: true },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: String, default: null },
    rescheduledFromSlotId: { type: String, default: null },
    rescheduledToSlotId: { type: String, default: null },
}, { timestamps: true }); // Automatically add createdAt and updatedAt fields

// Enforce uniqueness on (Plant/Warehouse, DOC Type, Appointment Date, Start Time, End Time) for active bookings
slotSchema.index(
    { warehouse: 1, doc_type: 1, startDate: 1, startTime: 1, endTime: 1 },
    {
        unique: true,
        name: "unique_active_booking_slot",
        partialFilterExpression: { isActiveBooking: true },
    }
);

const SlotModel = mongoose.model('bookedslots', slotSchema);
export default SlotModel;
