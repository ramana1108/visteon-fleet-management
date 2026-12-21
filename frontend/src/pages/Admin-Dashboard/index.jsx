import React, { useEffect, useState } from "react";
import Navbar from "../../components/navbar";
import Sidebar from "../../components/sidebar";
import Card from "../../components/card";
import { Route } from "react-router-dom";
import { DateCalendar } from "@mui/x-date-pickers";
import ScrollableSidebar from "../../components/supplier-sidebar";

import Statscard from "../../components/statscard";
import Calendar from "../../components/calendar";
import { SupplierList } from "../SupplierList";
import SupplierRequests from "../../components/supplier-sidebar";
import Container from '../../components/container'
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setLoader } from "../../utils/redux/loaderSlice";
import toast from "react-hot-toast";
import { setSelectedDate } from "../../utils/redux/store";

const AdminDashboard = () => {
  const today = useSelector((state) => state.calendar.today);
    useEffect(() => {
     
        dispatch(setSelectedDate(today));
      
    }, []);
    

  const [dockType,setDockType]=useState()
  const [warehouse, setWarehouse] = useState(null);
  const token = localStorage.getItem("accessToken");
  const [supplierCount,setSupplierCount] = useState(0);
  const [supplierRequestCount,setSupplierRequestCount] = useState(0);
 
  const selectDate =  useSelector((state) => state.calendar.selectedDate);
    
  const dispatch=useDispatch()
  useEffect(() => {

    const fetchData = async () => {
      dispatch(setLoader(true))
      try {
        const response = await axios.get(
          `${import.meta.env.VITE_API_URL}/api/suppliers`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            params: {
              page : 1, limit : 10
            },
          
          }
        );
        setSupplierCount(response.data.total);
        dispatch(setLoader(false))
      } catch (error) {
        dispatch(setLoader(false))
        console.error("Error fetching suppliers", error);
        if (error.response && error.response.status === 400) {
          // Token might be expired or invalid
          toast.error('Session expired. Please log in again.');
          window.location.href = "/login"; // Redirect to login page
        }
      }
    };

    const fetchBookedSlots = async () => {
      dispatch(setLoader(true))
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
              warehouse: warehouse,
              doc_type:dockType
            },
          }
        );
     
        setSupplierRequestCount(response.data.totalCount);
        dispatch(setLoader(false))
      } catch (error) {
        dispatch(setLoader(false))
        console.error("Error fetching booked slots:", error);
        if (error.response && error.response.status === 400) {
          // Token might be expired or invalid
          toast.error('Session expired. Please log in again.');
          window.location.href = "/login"; // Redirect to login page
        }
      } 
    };
 fetchBookedSlots()
    fetchData();
  }, [selectDate, warehouse, dockType]);

  return (
    <Container>
      {/* <h1 className="mb-4 text-3xl font-bold">DASHBOARD</h1> */}
    <div className=" flex ">
      
      <div className="w-[65%] ">
        <div className="flex flex-col ">
          <div className="flex flex-row  gap-6 mb-4">
            <Statscard title={"No. of Suppliers" } count={supplierCount || 0} className="flex-1" />
            <Statscard title={"No. of Request Supply Per Day" }  count={supplierRequestCount || 0} className="flex-1" />
          </div>
          <div className="">
            <Calendar className="" />
          </div>
        </div>
      </div>
      <div className="w-[35%] ml-5  h-[85vh]">
        <SupplierRequests className=" h-[85vh]" setDockType={setDockType} setWarehouse={setWarehouse} />
      </div>
    </div>
    </Container>
  );
};

export default AdminDashboard;
