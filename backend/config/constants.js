export const MESSAGE_CODES = {
  SUCCESS: { code: 200, message: "Login successful" },
  INVALID_CREDENTIALS: { code: 401, message: "Invalid credentials" },
  SERVER_ERROR: { code: 500, message: "Server error" },
  NOT_FOUND: {code: 400, message: "Not found"}
};

export const JWT_EXPIRATION = {
  ACCESS_TOKEN: "1d",
  REFRESH_TOKEN: "1d",
};
