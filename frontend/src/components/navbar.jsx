import React, { useEffect, useRef, useState } from 'react';
import { FaDownload, FaUserCircle } from 'react-icons/fa';
import { IoMdNotifications } from 'react-icons/io';
import { IoSettingsOutline, IoLogOutOutline } from 'react-icons/io5';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../utils/redux/authSlice'; // adjust the path as necessary
import { Divider } from '@mui/material';

import SupplierReportPDF from '../PDF/reportPDF';
import { pdf, PDFDownloadLink } from '@react-pdf/renderer';
import axios from 'axios';
import { useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
const Navbar = () => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dispatch = useDispatch();
  const [supplierData,setSupplierData]=useState([])
  const [countSupplierBookSlot,setCountSupplierBookSlot]=useState()
  const [compltedSlotData,setCompltedSlotData]=useState()
  const [noShowSlotData,setNOShowSlotData]=useState()
  const dropdownRef = useRef(null);

  // const [arrayOfEndTime,setArrayOfEndTime]=useState([])
  const location=useLocation()
  const selectDate = useSelector((state) => state.calendar.selectedDate);
  const toggleDropdown = () => {
    setIsDropdownOpen(!isDropdownOpen);
  };

  const closeDropdown = () => {
    setIsDropdownOpen(false);
  };

  const handleLogout = () => {
    dispatch(logout());
    localStorage.removeItem('accessToken');
    localStorage.removeItem("user_type")
    localStorage.removeItem("admin_name")
    localStorage.removeItem("supplier_name")
    localStorage.removeItem("plant_dock_name")
    localStorage.removeItem("admin_id")
    // Optionally, you can also redirect the user to the login page
    window.location.href = '/login';
  };

//   const downloadReport = async () => {
//     // Create a PDF document
//     const blob = await pdf(<SupplierReportPDF />).toBlob();
    
//     // Create a link to download the PDF
//     const url = URL.createObjectURL(blob);
//     const link = document.createElement('a');
//     link.href = url;
//     link.setAttribute('download', 'supplier_report.pdf');

//     // Append the link to the body, click it, and remove it
//     document.body.appendChild(link);
//     link.click();
//     document.body.removeChild(link);
// };
 const fetchBookedSlots = async () => {
    try {
      const token = localStorage.getItem("accessToken");
      const date = selectDate ? selectDate.format("YYYY-MM-DD") : "";

      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/book-slots`,
       
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            date: date,
          },
        }
      );

      if (response?.data && typeof response.data === "object") {
        console.log("from nav bar dashboard", response.data.bookedSlots)
        // setArrayOfStartTime(response.data.bookedSlots.map((item,index)=>(`${item.startTime}-${item.endTime}`)))
        setSupplierData(Array.isArray(response.data.bookedSlots) ? response.data.bookedSlots : [])
        setCountSupplierBookSlot(response.data.totalCount)
        setCompltedSlotData(response.data.completedCount)
        setNOShowSlotData(response.data.noShowCount)
      }

      // setCardsData(response.data);
    } catch (error) {
      // setError("Failed to fetch booked slots");
      console.error("Error fetching booked slots:", error);
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
      }
    } finally {
      // setLoading(false);
    }
  };
useEffect(() => {
 

  fetchBookedSlots();
}, [selectDate]);


const showDownloadButton = location.pathname === '/' || location.pathname === '/admin-dashboard';



// Close dropdown if clicking outside
useEffect(() => {
  const handleClickOutside = (event) => {
    if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
      closeDropdown();
    }
  };

  document.addEventListener("mousedown", handleClickOutside);
  return () => {
    document.removeEventListener("mousedown", handleClickOutside);
  };
}, []);


  return (
    <nav className="bg-white w-full flex justify-end p-4 z-20 relative">
      <div className="flex items-center space-x-4">
     
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={toggleDropdown}
            className="text-orange-500 relative z-20"
            
          >
            <FaUserCircle size={30} />
          </button>
          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white shadow-lg rounded-md overflow-hidden z-30">
              <div className="py-1">
                {/* <button
                  onClick={closeDropdown}
                  className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full text-left"
                >
                  <IoSettingsOutline className="mr-2" size={20} /> Settings
                </button>
                <button
                  onClick={closeDropdown}
                  className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full text-left"
                >
                  <FaUserCircle className="mr-2" size={20} /> Profile
                </button> */}
                <button
                  onClick={() => {
                    closeDropdown();
                    handleLogout();
                  }}
                  className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full text-left"
                >
                  <IoLogOutOutline className="mr-2" size={20} /> Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
