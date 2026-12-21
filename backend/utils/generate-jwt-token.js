import jwt from "jsonwebtoken";

const generateAccessToken = (email, expiresIn = "15") => {
  const payload = { email };
  const secretKey = process.env.JWT_SECRET_KEY
  return jwt.sign(payload, secretKey, expiresIn)
};


export default generateAccessToken