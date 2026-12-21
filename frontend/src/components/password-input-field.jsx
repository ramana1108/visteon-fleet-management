import React, { useState } from "react";
import { FaEyeSlash, FaEye } from "react-icons/fa";

const PasswordInputField = ({
  id,
  value,
  onChange,
  placeholder,
  label,
  text,
  firstInput,
  marginBottomClass = "mb-4",
}) => {
  const [showPassword, setShowPassword] = useState(false);
  console.log(showPassword)
  const toggleShowPassword = () => {
    setShowPassword(!showPassword);
  };
  return (
    <div
      className={`flex items-center ${firstInput ? "my-4" : marginBottomClass}`}
    >
      <label className={`${text ? "mr-2" : "mr-0"}`}>{text}</label>
      <label className="relative cursor-pointer App">
        <input
          id={id}
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="h-10 w-96 px-6 text-[16px] text-[#484b6a]  border-2 rounded-lg border-opacity-50 outline-none focus:border-[#484b6a]  placeholder-gray-300 placeholder-opacity-0 transition duration-200"
        />
        <span className="text-[16px] bg-white text-black text-opacity-80 absolute left-4 top-1.5 px-1 transition duration-200 input-text">
          {label}
        </span>
        <button
          type="button"
          onClick={toggleShowPassword}
          className="absolute right-0 top-1 px-4 py-2 text-[#484b6a]"
        >
          {showPassword ? <FaEyeSlash size={20} /> : <FaEye size={20} />}
        </button>
      </label>
    </div>
  );
};

export default PasswordInputField;
