import React, { useState } from "react";
import { FaEyeSlash, FaEye } from "react-icons/fa";
import axios from "axios";
import LoginBanner from "../../assets/images/login-banner.jpg";
import { useNavigate } from "react-router-dom"; // Import useNavigate for redirection
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import { setUserDetails } from "../../context/actions/userAction";
import { setUser } from "../../utils/redux/authSlice";


export const Login = () => {
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate(); // Initialize useNavigate for redirection
const dispatch=useDispatch()
  const toggleShowPassword = () => {
    setShowPassword(!showPassword);
  };

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/user/login`,
        { email, password }
      );
      console.log(response.data); // Log the response data
  
      const {
        accessToken,
        refreshToken,
        userType,
        supplier_name,
        admin_name,
        plant_dock_name,
        admin_id,
      } = response.data;

      if(response){
        dispatch(setUser(response.data))
      }

      if (!accessToken) {
        setError("Login failed: No access token received.");
        return;
      }

      const normalizedRole = String(userType || "").toLowerCase();
      if (normalizedRole === "admin" || normalizedRole === "plant_admin") {
        localStorage.setItem("accessToken", accessToken);
        localStorage.setItem("admin_name", admin_name || "");
        localStorage.setItem("user_type", normalizedRole);
        if (plant_dock_name) {
          localStorage.setItem("plant_dock_name", plant_dock_name);
        } else {
          localStorage.removeItem("plant_dock_name");
        }
        if (admin_id) {
          localStorage.setItem("admin_id", admin_id);
        } else {
          localStorage.removeItem("admin_id");
        }
      } else {
        localStorage.setItem("accessToken", accessToken);
        localStorage.setItem("supplier_name", supplier_name || "");
        localStorage.setItem("user_type", normalizedRole);
        localStorage.removeItem("plant_dock_name");
        localStorage.removeItem("admin_id");
      }
      if (refreshToken) {
        localStorage.setItem("refreshToken", refreshToken);
      }

      toast.success("Successfully logged In")
      if (normalizedRole === "supplier") {
        navigate("/supplier-dashboard");
      } else if (normalizedRole === "plant_admin") {
        navigate("/scheduled-blocks");
      } else if (normalizedRole === "admin") {
        navigate("/admin-dashboard");
      } else {
        setError("Unrecognized user type. Please contact support.");
      }
    } catch (error) {
      console.error(
        "Login failed:",
        error.response ? error.response.data : error.message
      );
      const errMsg = error.response?.data?.message || "Invalid email or password";
      toast.error(errMsg);
    }
  };

  return (
    <div className="bg-gray-200 flex justify-center items-center w-screen h-screen overflow-hidden">
      <main className="flex flex-col sm:flex-row items-center w-full h-full bg-white shadow-lg">
        <div className="hidden sm:block w-full sm:w-1/2 h-full p-4">
          <img
            src={LoginBanner}
            alt="Login Visual"
            className="w-full h-full object-cover rounded-xl"
          />
        </div>
        <div className="flex flex-col justify-center items-center w-full sm:w-1/2 p-8 space-y-6 h-full">
          <div className="text-start w-full">
            <h1 className="text-gray-700 text-5xl font-bold">Visteon Login</h1>
          </div>
          <form onSubmit={handleLogin} className="w-full space-y-3">
            <div>
              <input
                type="text"
                required
                placeholder="Email Address or Username"
                className="w-full mt-2 px-4 py-3 text-gray-800 bg-gray-100 outline-none border focus:border-gray-600 shadow-sm rounded-md"
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Password"
                  className="w-full mt-2 px-4 py-3 text-gray-800 bg-gray-100 outline-none border focus:border-gray-600 shadow-sm rounded-lg"
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={toggleShowPassword}
                  className="absolute right-0 top-3 px-4 py-2 text-gray-300"
                >
                  {showPassword ? (
                    <FaEyeSlash color="#000000" size={20} />
                  ) : (
                    <FaEye color="#000000" size={20} />
                  )}
                </button>
              </div>
            </div>
            {error && <div className="text-red-600">{error}</div>}
            <button
              className="w-full px-4 py-3 text-white font-medium bg-orange-600 hover:bg-orange-800 rounded-md transition duration-150"
              type="submit"
            >
              Log in
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};

export default Login;
