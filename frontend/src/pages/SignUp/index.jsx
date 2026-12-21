import React, { useState } from "react";
import { FaEyeSlash, FaEye } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import InputField from "../../components/input-field";
import PasswordInputField from "../../components/password-input-field";

export const SignUp = () => {
  const [userName, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [isChecked, setIsChecked] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleNameChange = (e) => {
    setUsername(e.target.value);
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
  };

  console.log(password, userName, email)

  const handleCheckboxChange = () => {
    const newUserType = isChecked
      ? isChecked === "manufacturer"
        ? "manufacturer"
        : "supplier"
      : "manufacturer";
    setIsChecked((prevState) => !prevState);
    setUserType(newUserType);
  };

  
  return (
    <div className="bg-[#fafafa] min-h-screen flex justify-center items-center">
      <main className="flex flex-col items-center py-5 justify-center px-4 bg-white w-full sm:w-[30%] shadow-lg rounded-xl">
        <div className="max-w-sm w-full text-[#484b6a] space-y-4">
          <div className="text-start pb-8">
            <h3 className="text-[#484b6a] text-2xl font-bold sm:text-3xl">
              Create an account
            </h3>
          </div>
          <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
            <div className="text-center">
              <label className="flex items-center w-[55%] justify-center gap-2 bg-[#e4e5f1] p-1 rounded-md cursor-pointer shadow-inner">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={isChecked}
                  onChange={handleCheckboxChange}
                />
                <span
                  className={`flex items-center justify-center w-24 py-2 px-2 text-sm font-medium rounded ${
                    !isChecked
                      ? "bg-[#d2d3db] text-black"
                      : "text-[#484b6a] bg-white"
                  }`}
                >
                  Manufacturer
                </span>
                <span
                  className={`flex items-center justify-center w-24 py-2 px-2 text-sm font-medium rounded ${
                    isChecked
                      ? "bg-[#d2d3db] text-black"
                      : "text-[#484b6a] bg-white"
                  }`}
                >
                  Supplier
                </span>
              </label>
            </div>
            <InputField
              id="barcode"
              value={userName}
              onChange={handleNameChange}
              firstInput={false}
              placeholder="name"
              label="Name"
            />
            <InputField
              id="barcode"
              value={email}
              onChange={handleEmailChange}
              firstInput={false}
              placeholder="email"
              label="Email"
            />
            <PasswordInputField
              id="password"
              value={password}
              onChange={handlePasswordChange}
              firstInput={false}
              placeholder="Enter your password"
              label="Password"
            />
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-x-3">
                <input
                  type="checkbox"
                  id="remember-me-checkbox"
                  className="hidden peer"
                />
                <label
                  htmlFor="remember-me-checkbox"
                  className="relative flex w-5 h-5 bg-[#d2d3db] border rounded-md cursor-pointer peer-checked:bg-[#9394a5] after:absolute after:inset-0 after:m-auto after:w-1.5 after:h-2.5 after:border-r-2 after:border-b-2 after:border-white after:rotate-45"
                ></label>
                <span className="text-[#484b6a]">Remember me</span>
              </div>
              <a
                href="/login"
                className="text-[#9394a5] hover:text-[#484b6a] underline"
              >
                Already a user
              </a>
            </div>
            <button className="w-full px-4 py-2 text-white font-medium bg-[#ff8409] hover:bg-[#c6662f] rounded-lg transition duration-150">
              Sign up
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
