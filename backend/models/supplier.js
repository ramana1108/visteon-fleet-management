import mongoose, { mongo } from "mongoose";

const ALL_DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

const SupplierSchema = new mongoose.Schema({
    name: { type: String },
    email: { type: String ,required: true, unique: true, lowercase: true},
    phoneNo: { type: Number },
    password: { type: String },
    region: { type: String, default: "" },
    user_type: { type: String,default:"supplier" },
    is_deleted:{type:Boolean,default:false},
    bookingWindow: {
        isEnabled: { type: Boolean, default: true },
        startTime: { type: String, default: "" },
        endTime: { type: String, default: "" },
        slotDuration: { type: Number, default: null },
        allowedDays: { type: [String], default: ALL_DAYS },
    },

})

const SupplierModel = mongoose.model("supplier", SupplierSchema);
export default SupplierModel
