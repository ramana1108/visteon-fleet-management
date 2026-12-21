import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  FaTachometerAlt,
  FaChartBar,
  FaCogs,
  FaUsers,
  FaChevronLeft,
  FaChevronRight,
  FaRegCalendarAlt,
} from "react-icons/fa";
import { FaGear } from "react-icons/fa6";
const Sidebar = ({ userType }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed);
  };

  return (
    <div
      className={`flex flex-col ${
        isCollapsed ? "w-20 flex items-center" : "w-64"
      }  bg-white text-black transition-all duration-300 relative`}
    >
      <div className={`flex items-center justify-center p-4  w-full `}>
        <img src="./logo.jpg" alt="Visteon Logo" className={`${isCollapsed && "w-20"} w-32`} />
      </div>
      {/* Admin-specific links */}
      {userType === "admin" && (
        <>
          
          <NavLink
            to="/admin-dashboard"
            className={({ isActive }) =>
              `p-4 flex items-center rounded-md font-semibold m-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaTachometerAlt className="mr-2" />
            {!isCollapsed && "Dashboard"}
          </NavLink>
          <NavLink
            to="/supplierlist"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md m-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaChartBar className="mr-2" />
            {!isCollapsed && "Supplier List"}
          </NavLink>
          <NavLink
            to="/registersupplier"
            className={({ isActive }) =>
              `p-4 flex font-semibold items-center rounded-md m-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaCogs className="mr-2" />
            {!isCollapsed && "Register Supplier"}
          </NavLink>

          <NavLink
            to="/allbookedappointments"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaUsers className="mr-2" />
            {!isCollapsed && "Book Appointments"}
          </NavLink>
           <NavLink
            to="/configuration"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaGear className="mr-2"  />
          
            {!isCollapsed && "Configuration"}
          </NavLink>

          <NavLink
            to="/scheduled-blocks"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-[#F4510B] text-[#FFFFFF]" : "hover:bg-gray-200"
              }`
            }
          >
            <FaRegCalendarAlt className="mr-2" />

            {!isCollapsed && "Scheduled & Blocks"}
          </NavLink>

          <NavLink
            to="/calendar"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaRegCalendarAlt className="mr-2"/>
            
            {!isCollapsed && "Calendar"}
          </NavLink>

          <NavLink
            to="/overview-summary"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaRegCalendarAlt className="mr-2"/>
            
            {!isCollapsed && "Overview"}
          </NavLink>

        </>
      )}

      {/* Plant Admin links (only delegated modules) */}
      {userType === "plant_admin" && (
        <>
          <NavLink
            to="/admin-dashboard"
            className={({ isActive }) =>
              `p-4 flex items-center rounded-md font-semibold m-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaTachometerAlt className="mr-2" />
            {!isCollapsed && "Dashboard"}
          </NavLink>
          <NavLink
            to="/supplierlist"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md m-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaChartBar className="mr-2" />
            {!isCollapsed && "Supplier List"}
          </NavLink>
          <NavLink
            to="/scheduled-blocks"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-[#F4510B] text-[#FFFFFF]" : "hover:bg-gray-200"
              }`
            }
          >
            <FaRegCalendarAlt className="mr-2" />
            {!isCollapsed && "Scheduled & Blocks"}
          </NavLink>
          <NavLink
            to="/calendar"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaRegCalendarAlt className="mr-2" />
            {!isCollapsed && "Calendar"}
          </NavLink>
        </>
      )}

      {/* Supplier-specific links */}
      {userType === "supplier" && (
        <>
          <NavLink
            to="/supplier-dashboard"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mt-8 mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaUsers className="mr-2" />
            {!isCollapsed && "Book Appointment"}
          </NavLink>

          {/* New Booked Appointments Link */}
          <NavLink
            to="/bookedappointments"
            className={({ isActive }) =>
              `p-4 flex items-center font-semibold rounded-md mx-2 ${
                isActive ? "bg-primary-600 text-white" : "hover:bg-gray-200"
              }`
            }
          >
            <FaUsers className="mr-2" />
            {!isCollapsed && "Booked Appointments"}
          </NavLink>
        </>
      )}
      <div className="absolute bottom-0 right-9 flex  mb-4">
        <button onClick={toggleSidebar} className="focus:outline-none">
          {isCollapsed ? <FaChevronRight /> : <FaChevronLeft />}
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
