import User from "../../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import SupplierModel from "../../models/supplier.js";
import PlantAdmin from "../../models/plantAdmin.js";
import { MESSAGE_CODES, JWT_EXPIRATION } from "../../config/constants.js";
import Configuration from "../../models/configuration.js";



// Static admin credentials
const admins = [
  {
    email: "admin1@example.com",
    password: await bcrypt.hash("adminPassword1", 10),
    user_type: "admin"
  },
  {
    email: "admin2@example.com",
    password: await bcrypt.hash("adminPassword2", 10),
    user_type: "admin"
  },
  {
    email: "sekarnadar456@gmail.com",
    password: await bcrypt.hash("J59N1X1oLk", 10),
    user_type: "supplier"
  }
];

export const LoginUser = async (req, res) => {
  const { email, password } = req.body;
  try {
    const lowerCaseEmail = email.toLowerCase();

    // Check if the user is one of the static admins
    const adminUser = await User.findOne({ email: lowerCaseEmail }); // Corrected here
    console.log(adminUser)
    if (adminUser) {
      const isMatch = await bcrypt.compare(password, adminUser.password); // Await here
      console.log(isMatch);
      if (!isMatch) {
        console.log("Invalid credentials");
        return res
          .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
          .json({ message: "Invalid admin credentials" });
      }

      const accessToken = jwt.sign(
        { userId: adminUser.email, userType: adminUser.user_type },
        process.env.JWT_SECRET_KEY,
        { expiresIn: JWT_EXPIRATION.ACCESS_TOKEN }
      );

      const refreshToken = jwt.sign(
        { userId: adminUser.email },
        process.env.JWT_SECRET_KEY,
        { expiresIn: JWT_EXPIRATION.REFRESH_TOKEN }
      );

      return res.status(MESSAGE_CODES.SUCCESS.code).json({
        message: MESSAGE_CODES.SUCCESS.message,
        accessToken,
        refreshToken,
        admin_name:adminUser.name,
        userType: adminUser.user_type,
      });
    }

    // Check PlantAdmin accounts (by email or username)
    const plantAdmin = await PlantAdmin.findOne({
      $or: [{ email: lowerCaseEmail }, { username: lowerCaseEmail }],
    });
    if (plantAdmin) {
      const isMatch = await bcrypt.compare(password, plantAdmin.password_hash);
      if (!isMatch) {
        return res
          .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
          .json({ message: "Invalid credentials" });
      }

      if (plantAdmin.status !== "Active") {
        return res.status(403).json({
          message: "Your Plant Admin account is inactive. Please contact the Main Admin.",
        });
      }

      const accessToken = jwt.sign(
        {
          userId: plantAdmin.email,
          userType: "plant_admin",
          plantAdminId: String(plantAdmin._id),
          adminId: plantAdmin.admin_id,
          plantDockName: plantAdmin.plant_dock_name,
        },
        process.env.JWT_SECRET_KEY,
        { expiresIn: JWT_EXPIRATION.ACCESS_TOKEN }
      );

      const refreshToken = jwt.sign(
        {
          userId: plantAdmin.email,
          userType: "plant_admin",
          plantAdminId: String(plantAdmin._id),
          adminId: plantAdmin.admin_id,
          plantDockName: plantAdmin.plant_dock_name,
        },
        process.env.JWT_SECRET_KEY,
        { expiresIn: JWT_EXPIRATION.REFRESH_TOKEN }
      );

      return res.status(MESSAGE_CODES.SUCCESS.code).json({
        message: MESSAGE_CODES.SUCCESS.message,
        accessToken,
        refreshToken,
        admin_name: plantAdmin.admin_name,
        admin_id: plantAdmin.admin_id,
        plant_dock_name: plantAdmin.plant_dock_name,
        userType: "plant_admin",
      });
    }

    // If not admin or plant admin, check in SupplierModel
    const user = await SupplierModel.findOne({ email: lowerCaseEmail, is_deleted: false });
    if (!user) {
      return res
        .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
        .json({ message: "Unauthorized user" });
    }

    if (!user.password) {
      return res
        .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
        .json({ message: "Login password not configured. Please contact Admin." });
    }

    const isMatch = await bcrypt.compare(password, user.password); // Await here
    if (!isMatch) {
      return res
        .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
        .json({ message: "Invalid credentials" });
    }

    const accessToken = jwt.sign(
      { userId: user.email, userType: "supplier" },
      process.env.JWT_SECRET_KEY,
      { expiresIn: JWT_EXPIRATION.ACCESS_TOKEN }
    );

    const refreshToken = jwt.sign(
      { userId: user.email },
      process.env.JWT_SECRET_KEY,
      { expiresIn: JWT_EXPIRATION.REFRESH_TOKEN }
    );

    res.status(MESSAGE_CODES.SUCCESS.code).json({
      message: MESSAGE_CODES.SUCCESS.message,
      accessToken,
      refreshToken,
      supplier_name:user.name,
      userType: "supplier", // Add user type to response
    });
  } catch (error) {
    console.log(error);
    res
      .status(MESSAGE_CODES.SERVER_ERROR.code)
      .json({ message: MESSAGE_CODES.SERVER_ERROR.message });
  }
};
export const getUserPhoneNumber = async (req, res) => {
  const email = req.user.userId;
  console.log(email);
  try {
    const user = await SupplierModel.findOne({ email: email });
    if (!user) {
      return res.status(404).json({ message: "user not found" });
    }

    res
      .status(MESSAGE_CODES.SUCCESS.code)
      .json({ message: MESSAGE_CODES.SUCCESS.message, phoneNo: user.phoneNo });
  } catch (error) {
    console.log(error.message);
  }
};

export const getAccessToken = (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    res
      .status(MESSAGE_CODES.NOT_FOUND.code)
      .json({ message: `Refresh token ${MESSAGE_CODES.NOT_FOUND.message}` });
  }
  try {
    jwt.verify(refreshToken, process.env.JWT_SECRET_KEY, (error, decoded) => {
      if (error) {
        res
          .status(MESSAGE_CODES.INVALID_CREDENTIALS.code)
          .json({ message: "invalid refresh token" });
      }

      const accessToken = jwt.sign(
        { userId: decoded.userId },
        process.env.JWT_SECRET_KEY,
        {
          expiresIn: JWT_EXPIRATION.ACCESS_TOKEN,
        }
      );

      res
        .status(MESSAGE_CODES.SUCCESS.code)
        .json({ message: "access token generated successfully", accessToken });
    });
  } catch (error) {
    console.log(error.message);
  }
};

export const setBinandPallet=async(req,res)=>{
  const {bin,pallet,time_slot,calendar_interval,palletTimeUnits,palletOriginalTime,binTimeUnits,binOriginalTime,document,warehouses}=req.body
  try{
     const user=await Configuration.findOne({})

     if(!user){
      return res.status(200).json({status:"error",code:404,message:"Admin not found"})
     }
     user.bin=bin
     user.pallet=pallet
     user.time_slot=time_slot
     user.calendar_interval = calendar_interval
     user.palletTimeUnits=palletTimeUnits
     user.palletOriginalTime=palletOriginalTime
     user.binTimeUnits=binTimeUnits
     user.binOriginalTime=binOriginalTime

     if (Array.isArray(warehouses)) {
      const normalizedWarehouses = warehouses.map((wh) => ({
        name: typeof wh?.name === "string" ? wh.name.trim() : "",
        isEnable: wh?.isEnable ?? true,
        documents: Array.isArray(wh?.documents)
          ? wh.documents.map((doc) => ({
              name: typeof doc?.name === "string" ? doc.name.trim() : "",
              isEnable: doc?.isEnable ?? true,
              startTime: String(doc?.startTime ?? "7"),
              endTime: String(doc?.endTime ?? "20"),
            }))
          : [],
      }));

      user.warehouses = normalizedWarehouses;
      user.document = normalizedWarehouses.flatMap((wh) =>
        wh.documents.map((doc) => ({
          name: doc.name,
          isEnable: Boolean(wh.isEnable && doc.isEnable),
          startTime: doc.startTime,
          endTime: doc.endTime,
          warehouse: wh.name,
        }))
      );
     } else if (Array.isArray(document)) {
      user.document=document
     }

     await user.save()

     return res.status(200).json({status:"success",code:200,message:"Data Updated successfully"})
    
  }catch(err){
    console.log(err)
    return res.status(500).json({status:"error",code:500,message:"Internal server error"})
  }
}

export const getConfiguration=async(req,res)=>{
  try{
     const user=await Configuration.findOne({})
     if(!user){
      return res.status(200).json({status:"error",code:404,message:"Admin not found"})
     }
    
     return res.status(200).json({status:"success",code:200,message:"Data Updated successfully",data:user})
    
  }catch(err){
    console.log(err)
    return res.status(500).json({status:"error",code:500,message:"Internal server error"})
  }
}