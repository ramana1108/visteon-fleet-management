import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true},
  email: { type: String, required: true, unique: true,lowercase: true },
  password: { type: String, required: true },
  user_type: { type: String, required: true, enum: ['supplier', 'admin'] },
  isVerified: { type: Boolean, default: false },
}, { timestamps: true });

const User = mongoose.model("User", UserSchema);

export default User;
