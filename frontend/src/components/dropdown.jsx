import { ArrowDropDown } from "@mui/icons-material";
import { useState, useRef, useEffect } from "react";


const Dropdown = ({ options=[], selectedOption, onSelect, placeholder = "Select an option" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        className="p-2 font-medium text-lg rounded-md bg-white border-2  outline-none flex justify-between items-center text-black w-full hover:cursor-pointer"
        onClick={() => setIsOpen((prev) => !prev)}
      >
        {selectedOption || placeholder}
        <ArrowDropDown />
      </button>

      {isOpen && (
        <ul className="absolute bg-white border-2  rounded-md w-full mt-2 z-10">
          {options.map((option, index) => (
            <li
              key={index}
              className="p-2 cursor-pointer hover:bg-orange-500 text-black"
              onClick={() => {
                onSelect(option);
                setIsOpen(false); // Close dropdown after selection
              }}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Dropdown;
