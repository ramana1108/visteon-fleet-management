import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import Calendar from "../../components/calendar";
import dayjs from "dayjs";
import moment from "moment";
import toast from "react-hot-toast";
import { setLoader } from "../../utils/redux/loaderSlice";
import { setSelectedDate as setCalendarSelectedDate } from "../../utils/redux/store";
import { ArrowDropDown } from "@mui/icons-material";
import Dropdown from "../../components/dropdown";
import {
  FIXED_BREAK_DEFAULTS,
  MINIMUM_ADVANCE_MINUTES,
  findBlockForSlot,
  formatMinutesToLabel,
  getDocumentsForWarehouse,
  isSlotAtLeastAdvanceMinutes,
  parseConfigurationResponse,
  parseTimeLabelToMinutes,
} from "../../utils/utils";

const SupplierDashboard = () => {
  const dispatch=useDispatch()
  const selectDate = useSelector((state) => state.calendar.selectedDate);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [supplierName, setSupplierName] = useState("");
  const [noOfBins, setNoOfBins] = useState(0);
  const [vehicleNumber, setVehicleNumber] = useState();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [view, setView] = useState("slots");
  const [supplierDescription, setSupplierDescription] = useState("");
  const [slotId, setSlotId] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [selectedOption, setSelectedOption] = useState(""); // State for the selected radio option
 const user=useSelector(state=>state.user)
  const [noOfPallets, setNoOfPallets] = useState("");
  const [selectedDate, setSelectedDate] = useState(moment().format('YYYY-MM-DD'));
  const [arrayOfStartTime,setArrayOfStartTime]=useState([])
  const [arrayOfNextDayStartTime,setArrayOfNextDayStartTime]=useState([])
  const [arrayOfNextDayEndTime,setArrayOfNextDayEndTime]=useState([])
  const [arrayOfEndTime,setArrayOfEndTime]=useState([])
  const [binTime, setBinTime] = useState('');
  const [palletTime, setPalletTime] = useState('');
  const [timeSlotInterval, setTimeSlotInterval] = useState('');
  const token = localStorage.getItem("accessToken"); // Authorization token from localStorage
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState("Select Warehouse");
  const [isWarehouseDropdownOpen, setIsWarehouseDropdownOpen] = useState(false);
  const [docTypeOptions,setDocTypeOptions]=useState([])
  const [docTypesLoading, setDocTypesLoading] = useState(true);
  const [docTypesError, setDocTypesError] = useState("");
  const [fixedBreaks, setFixedBreaks] = useState(FIXED_BREAK_DEFAULTS);
  const [blockedSlots, setBlockedSlots] = useState([]);
  const [nextDayBlockedSlots, setNextDayBlockedSlots] = useState([]);
  const [blockInfoPopup, setBlockInfoPopup] = useState(null);
  const [supplierWindow, setSupplierWindow] = useState(null);
  const [backendSlots, setBackendSlots] = useState([]);
  const [nextAvailableDate, setNextAvailableDate] = useState(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [vehicleTypeOption,setVehicleTypeOption]=useState(["20 feet","40 feet","Canter","Tata ace"])
  const [selectedVehicleType, setSelectedVehicleType] = useState("");
  const [vehicleModeOption,setVehicleModeOption]=useState(["Local","Air","Sea","Courier"])
  const [selectedVehicleMode, setSelectedVehicleMode] = useState("");
  const [isModalOpen,setIsModalOpen]=useState(false)
  const [confirmSlotBookedDetails,setConfirmSlotBookedDetails]=useState("")



const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
const [selectedDocTypeOption,setSelectedDocTypeOption]=useState("Select Doc Type")

const formatVehicleNumber = (value) => {
  return value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 15);
};


const handleChangeWarehouse = (warehouseName) => {
  setSelectedWarehouse(warehouseName);
  setIsWarehouseDropdownOpen(false);
  // Reset selected document type, appointment date, and slot state when warehouse changes
  setSelectedDocTypeOption("Select Doc Type");
  dispatch(setCalendarSelectedDate(dayjs()));
  setSelectedSlot(null);
  setArrayOfStartTime([]);
  setArrayOfEndTime([]);
  setArrayOfNextDayStartTime([]);
  setArrayOfNextDayEndTime([]);
  setBlockedSlots([]);
  setNextDayBlockedSlots([]);
  setBackendSlots([]);
  setNextAvailableDate(null);
  setSlotsError("");
  setStartTimeForSpecificDock("");
  setEndTimeForSpecificDock("");
  setDocTypeOptions(getDocumentsForWarehouse(warehouses, warehouseName));
};

const handleChangeDoctypeOption = (value) => {
  setSelectedDocTypeOption(value);
  setSelectedSlot(null);
  setBackendSlots([]);
  setNextAvailableDate(null);
  setSlotsError("");
  const selectedDock = docTypeOptions.find((dock) => dock.name === value);
  if (selectedDock) {
    setStartTimeForSpecificDock(selectedDock.startTime);
    setEndTimeForSpecificDock(Number(selectedDock.endTime) + 1);
  }
  setIsDropdownOpen(false); // Close dropdown after selection
};



  useEffect(() => {
    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(intervalId);
  }, []);

  const selectedDateStr =
    selectDate && typeof selectDate.format === "function"
      ? selectDate.format("YYYY-MM-DD")
      : moment().format("YYYY-MM-DD");

  const handleSlotClick = async (time) => {
    if (!isSlotAtLeastAdvanceMinutes(selectedDateStr, time, Date.now(), MINIMUM_ADVANCE_MINUTES)) {
      toast.error("Booking must be made at least 2 hours in advance. Please select a later time slot.");
      return;
    }

    if (!selectedDocTypeOption || selectedDocTypeOption.toLowerCase() === "select doc type") {
      return;
    }

    dispatch(setLoader(true));
    try {
      // Re-verify real-time slot availability before opening the booking form
      const activeToken = localStorage.getItem("accessToken");
      const whParam =
        selectedWarehouse.toLowerCase() === "select warehouse" ? null : selectedWarehouse;
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/available-slots`, {
        headers: { Authorization: `Bearer ${activeToken}` },
        params: {
          date: selectedDateStr,
          warehouse: whParam,
          doc_type: selectedDocTypeOption,
        },
      });
      if (res?.data) {
        const freshSlots = Array.isArray(res.data.slots) ? res.data.slots : [];
        const freshAvail = Array.isArray(res.data.availableSlots) ? res.data.availableSlots : [];
        setBackendSlots(freshSlots);
        setNextAvailableDate(res.data.nextAvailableDate || null);
        setFilteredAvailableSlots(freshAvail);

        const targetSlot = freshSlots.find((s) => s.time === time);
        if (!targetSlot || !targetSlot.available || targetSlot.status !== "available") {
          toast.error(
            targetSlot?.reason === "Booked"
              ? "This slot was just booked by another supplier. Remaining slots refreshed."
              : targetSlot?.description || "This slot is no longer available."
          );
          return;
        }
      }
      setSelectedSlot(time);
      setView("booking");
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to verify slot availability.");
    } finally {
      dispatch(setLoader(false));
    }
  };
  

  const textAreaRef = useRef(null);


//Fetch ALL supplier request

// Function to convert hour to "8:00 PM" format

const [startTimeForSpecificDock,setStartTimeForSpecificDock]=useState("")
const [endTimeForSpecificDock,setEndTimeForSpecificDock]=useState("")
const formatTime = (hour) => {
 
  let numericHour = parseInt(hour, 10);
    // Convert 24 to 0 (midnight)
    if (numericHour === 24) {
      numericHour = 0;
    }
  const period = numericHour >= 12 ? "PM" : "AM";
  const formattedHour = numericHour % 12 === 0 ? 12 : numericHour % 12;
  return `${formattedHour}:00 ${period}`;
};

const fetchConfigurationData = async () => {
  setDocTypesLoading(true);
  setDocTypesError("");
  try {
    const response = await axios.get(
      `${import.meta.env.VITE_API_URL}/api/get/configuration`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const { ok, configData, enabledWarehouses, docTypes, errorMessage } = parseConfigurationResponse(response);
    if (!ok) {
      setDocTypesError(errorMessage);
      setWarehouses([]);
      setDocTypeOptions([]);
      return;
    }

    setBinTime(configData.bin || '');
    setPalletTime(configData.pallet || '');
    setTimeSlotInterval(configData.time_slot || 30);
    if (Array.isArray(configData.fixedBreaks) && configData.fixedBreaks.length > 0) {
      setFixedBreaks(configData.fixedBreaks);
    }
    setWarehouses(enabledWarehouses);
    if (enabledWarehouses.length > 0) {
      setDocTypeOptions([]);
    } else {
      setDocTypeOptions(docTypes);
    }
  } catch (err) {
    console.error('Error fetching configuration:', err);
    setDocTypesError("Failed to load document types.");
    if (err.response && err.response.status === 400) {
      // Token might be expired or invalid
      toast.error('Session expired. Please log in again.');
      window.location.href = "/login"; // Redirect to login page
    }
  } finally {
    setDocTypesLoading(false);
  }
};

const fetchSupplierBookingWindow = async () => {
  try {
    const response = await axios.get(
      `${import.meta.env.VITE_API_URL}/api/supplier/booking-window`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (response?.data?.bookingWindow) {
      setSupplierWindow(response.data.bookingWindow);
    }
  } catch (err) {
    console.error("Error fetching supplier booking window:", err);
  }
};

useEffect(() => {
    
  fetchConfigurationData();
  fetchSupplierBookingWindow();
}, [token]); // Only run once on component mount


const fetchBookedSlots = async () => {
    if (!selectedDocTypeOption || selectedDocTypeOption.toLowerCase() === "select doc type") {
      setArrayOfStartTime([]);
      setArrayOfEndTime([]);
      return;
    }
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
            warehouse:
              selectedWarehouse.toLowerCase() === "select warehouse"
                ? null
                : selectedWarehouse,
            doc_type:selectedDocTypeOption
          },
        }
      );

      if(response && Array.isArray(response.data?.bookedSlots)){
      
        setArrayOfStartTime(response.data.bookedSlots.map((item,index)=>(`${item.startTime}-${item.endTime}`)))
        setArrayOfEndTime(response.data.bookedSlots.map((item,index)=>(item.endTime)))
     
        const selectedDock = docTypeOptions.find(
          (dock) => selectedDocTypeOption === dock.name
        );
      
        if (selectedDock) {
          setStartTimeForSpecificDock(selectedDock.startTime);
        
          const endTime=Number(selectedDock.endTime)+1
          setEndTimeForSpecificDock(endTime)
        }
       
      }

      // setCardsData(response.data);
    } catch (err) {
      // setError("Failed to fetch booked slots");
      console.error("Error fetching booked slots:", err);
      if (err.response && err.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
      }
    } finally {
      // setLoading(false);
    }
  };

const fetchBookedSlotsForNextDay = async () => {
    if (!selectedDocTypeOption || selectedDocTypeOption.toLowerCase() === "select doc type") {
      setArrayOfNextDayStartTime([]);
      setArrayOfNextDayEndTime([]);
      return;
    }
    try {
  
     // Assuming selectedDate is a Day.js object
const nextDayDate = selectDate.add(1, 'day').format("YYYY-MM-DD");


      const token = localStorage.getItem("accessToken");
  

      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/book-slots`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            date: nextDayDate,
            warehouse:
              selectedWarehouse.toLowerCase() === "select warehouse"
                ? null
                : selectedWarehouse,
            doc_type: selectedDocTypeOption,
          },
        }
      );
  
      if (response && Array.isArray(response.data?.bookedSlots)) {
        setArrayOfNextDayStartTime(
          response.data.bookedSlots.map(
            (item) => `${item.startTime}-${item.endTime}`
          )
        );
        setArrayOfNextDayEndTime(
          response.data.bookedSlots.map((item) => item.endTime)
        );
       
      }
    } catch (err) {
      console.error("Error fetching booked slots:", err);
      if (err.response && err.response.status === 400) {
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login";
      }
    }
  };
  
  

  

const fetchBlockedSlots = async () => {
  try {
    const token = localStorage.getItem("accessToken");
    if (!token || !selectDate) return;
    const date = selectDate.format("YYYY-MM-DD");
    const nextDayDate = selectDate.add(1, "day").format("YYYY-MM-DD");
    const warehouseParam =
      selectedWarehouse.toLowerCase() === "select warehouse" ? null : selectedWarehouse;
    const docParam =
      selectedDocTypeOption.toLowerCase() === "select doc type" ? null : selectedDocTypeOption;

    const [todayRes, nextDayRes] = await Promise.all([
      axios.get(`${import.meta.env.VITE_API_URL}/api/blocked-slots/calendar`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { date, warehouse: warehouseParam, doc_type: docParam },
      }),
      axios.get(`${import.meta.env.VITE_API_URL}/api/blocked-slots/calendar`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { date: nextDayDate, warehouse: warehouseParam, doc_type: docParam },
      }),
    ]);

    if (todayRes?.data) {
      setBlockedSlots(Array.isArray(todayRes.data.blockedSlots) ? todayRes.data.blockedSlots : []);
      if (Array.isArray(todayRes.data.fixedBreaks) && todayRes.data.fixedBreaks.length > 0) {
        setFixedBreaks(todayRes.data.fixedBreaks);
      }
    }
    if (nextDayRes?.data) {
      setNextDayBlockedSlots(
        Array.isArray(nextDayRes.data.blockedSlots) ? nextDayRes.data.blockedSlots : []
      );
    }
  } catch (err) {
    console.error("Error fetching blocked slots:", err);
  }
};

const fetchAvailableSlotsFromServer = async (showSpinner = true) => {
  if (!selectedDocTypeOption || selectedDocTypeOption.toLowerCase() === "select doc type") {
    setBackendSlots([]);
    setNextAvailableDate(null);
    setSlotsError("");
    setSlotsLoading(false);
    return;
  }
  if (warehouses.length > 0 && (!selectedWarehouse || selectedWarehouse.toLowerCase() === "select warehouse")) {
    setBackendSlots([]);
    setNextAvailableDate(null);
    setSlotsLoading(false);
    return;
  }

  if (showSpinner) setSlotsLoading(true);
  setSlotsError("");
  try {
    const activeToken = localStorage.getItem("accessToken");
    const dateParam = selectDate ? selectDate.format("YYYY-MM-DD") : moment().format("YYYY-MM-DD");
    const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/available-slots`, {
      headers: { Authorization: `Bearer ${activeToken}` },
      params: {
        date: dateParam,
        warehouse:
          selectedWarehouse.toLowerCase() === "select warehouse" ? null : selectedWarehouse,
        doc_type: selectedDocTypeOption,
      },
    });
    if (response?.data) {
      setBackendSlots(Array.isArray(response.data.slots) ? response.data.slots : []);
      setNextAvailableDate(response.data.nextAvailableDate || null);
      if (Array.isArray(response.data.availableSlots)) {
        setFilteredAvailableSlots(response.data.availableSlots);
      }
      if (response.data.slotDuration) {
        setTimeSlotInterval(response.data.slotDuration);
      }
      if (response.data.bookingWindow) {
        setSupplierWindow(response.data.bookingWindow);
      }
    }
  } catch (err) {
    console.error("Error fetching available slots:", err);
    if (err.response?.status === 400 && /token/i.test(err.response?.data?.message || "")) {
      toast.error("Session expired. Please log in again.");
      window.location.href = "/login";
      return;
    }
    setSlotsError(err.response?.data?.message || "Failed to load available time slots.");
    setBackendSlots([]);
  } finally {
    setSlotsLoading(false);
  }
};

useEffect(() => {
  fetchAvailableSlotsFromServer(true);
  fetchBookedSlots();
  fetchBookedSlotsForNextDay();
  fetchBlockedSlots();
}, [selectDate, selectedWarehouse, selectedDocTypeOption]);

// Auto-refresh availability while viewing slots or refocusing tab
useEffect(() => {
  if (
    view !== "slots" ||
    !selectedDocTypeOption ||
    selectedDocTypeOption.toLowerCase() === "select doc type"
  ) {
    return;
  }

  const refreshSilently = () => {
    fetchAvailableSlotsFromServer(false);
    fetchBookedSlots();
  };

  const pollId = setInterval(refreshSilently, 15000);
  window.addEventListener("focus", refreshSilently);
  return () => {
    clearInterval(pollId);
    window.removeEventListener("focus", refreshSilently);
  };
}, [view, selectDate, selectedWarehouse, selectedDocTypeOption]);

  useEffect(() => {
    const textarea = textAreaRef.current;
    if (textarea) {
      textarea.style.height = "auto"; // Reset height
      textarea.style.height = `${textarea.scrollHeight}px`; // Adjust height based on scroll height
    }
  }, [supplierDescription]); // Adjust height when the value changes


 


  const generateTimeSlots = (date) => {
    const slots = [];
    if (supplierWindow && supplierWindow.isEnabled === false) {
      return slots;
    }

    const dayName = moment(date, "YYYY-MM-DD").format("dddd");
    if (
      supplierWindow &&
      Array.isArray(supplierWindow.allowedDays) &&
      !supplierWindow.allowedDays.includes(dayName)
    ) {
      return slots;
    }

    const isToday = moment(date, "YYYY-MM-DD").isSame(moment(nowMs), 'day');

    const dockStartMin = Number(startTimeForSpecificDock) * 60;
    const dockEndMin = Number(endTimeForSpecificDock) * 60;
    const winStartMin =
      supplierWindow?.startTime ? parseTimeLabelToMinutes(supplierWindow.startTime) : null;
    const winEndMin =
      supplierWindow?.endTime ? parseTimeLabelToMinutes(supplierWindow.endTime) : null;

    const effectiveStartMin =
      winStartMin !== null ? Math.max(dockStartMin, winStartMin) : dockStartMin;
    const effectiveEndMin =
      winEndMin !== null ? Math.min(dockEndMin, winEndMin) : dockEndMin;

    let startTime = moment(date, "YYYY-MM-DD").startOf("day").add(effectiveStartMin, "minutes");
    const endTime = moment(date, "YYYY-MM-DD").startOf("day").add(effectiveEndMin, "minutes");
    const customDuration = Number(supplierWindow?.slotDuration);
    const interval =
      customDuration >= 5 && customDuration <= 60 ? customDuration : Number(timeSlotInterval);

    if (isNaN(interval) || interval <= 0) {
      console.error("Invalid time slot interval provided. Please provide a valid number greater than 0.");
      return slots; // Return an empty array if interval is invalid
    }

    // Generate time slots based on the specified interval; skip slots already in the past on today
    while (startTime.isBefore(endTime)) {
      const label = startTime.format("h:mm A");
      if (!isToday || isSlotAtLeastAdvanceMinutes(date, label, nowMs, 0)) {
        slots.push(label);
      }
      startTime = startTime.add(interval, "minutes");
    }

    return slots;
};

const generateTimeSlotsForFutureDays = () => {
  const slots = [];
  const customDuration = Number(supplierWindow?.slotDuration);
  const interval =
    customDuration >= 5 && customDuration <= 60 ? customDuration : Number(timeSlotInterval);

  if (isNaN(interval) || interval <= 0) {
    console.error("Invalid time slot interval. Please provide a number greater than 0.");
    return slots;
  }

  let startTime = moment().startOf('day').add(Number(startTimeForSpecificDock), 'hours');
  const endTime = moment().startOf('day').add(Number(endTimeForSpecificDock), 'hours');

  while (startTime.isBefore(endTime)) {
    slots.push(startTime.format('h:mm A'));
    startTime = startTime.add(interval, 'minutes');
  }


  return slots;
};



// Example Usage:
const timeSlotsToday = generateTimeSlots(moment(nowMs).format('YYYY-MM-DD')); // For today
const timeSlotsTomorrow = generateTimeSlots(moment(nowMs).add(1, 'day').format('YYYY-MM-DD')); // For tomorrow
const timeSlots = generateTimeSlots(selectedDateStr)
const timeSlotsForFuture=generateTimeSlotsForFutureDays()

  



const filterAvailableSlots = (
  availableSlots,
  deliverySlots,
  dayBlockedSlots = blockedSlots,
  targetDateStr = selectedDateStr
) => {
  const customDuration = Number(supplierWindow?.slotDuration);
  const interval =
    customDuration >= 5 && customDuration <= 60
      ? customDuration
      : Number(timeSlotInterval) || 30;
  return availableSlots.filter(slot => {
    if (!isSlotAtLeastAdvanceMinutes(targetDateStr, slot, nowMs, MINIMUM_ADVANCE_MINUTES)) {
      return false;
    }

    if (findBlockForSlot(slot, interval, fixedBreaks, dayBlockedSlots)) {
      return false;
    }

    if (Array.isArray(deliverySlots) && deliverySlots.length === 0) {
      return true;
    }

    const slotTime = moment(slot, "h:mm A"); // Convert the slot into a moment object

    // Check if the slot falls within any delivery range
    return !deliverySlots.some(delivery => {
      let [start, end] = delivery.split('-').map(time => moment(time.trim(), "h:mm A"));
        // Adjust 12:00 AM to be the end of the current day (23:59)
        if (end.format('h:mm A') === '12:00 AM') {
          end = start.clone().add(1, 'day').startOf('day'); // Move 12:00 AM to next day's start
        }
      return slotTime.isBetween(start, end, null, '[)'); // Use '[]' to include the start and end times
    });
  });
};
// Get the filtered available slots
const [filteredAvailableSlots,setFilteredAvailableSlots]=useState(filterAvailableSlots(timeSlots, arrayOfStartTime, blockedSlots, selectedDateStr))


useEffect(() => {
  if (view === "slots") {
    const updatedAvailableSlots = filterAvailableSlots(timeSlots, arrayOfStartTime, blockedSlots, selectedDateStr);
    setFilteredAvailableSlots(updatedAvailableSlots);
  
  }
}, [view, arrayOfStartTime, blockedSlots, fixedBreaks, selectedDocTypeOption, selectDate, startTimeForSpecificDock, endTimeForSpecificDock, timeSlotInterval, supplierWindow, nowMs]);

useEffect(() => {

  const availableSlots = filterAvailableSlots(timeSlots, arrayOfStartTime)
  const slotInterval = 30; // Expected interval between slots in minutes
  const deliveryDurationInMinutes = 60; // Assuming the delivery takes 1 hour

  // Function to find missing time slots between available ones
  const findMissingSlots = (slots) => {
    const missingSlots = [];

    for (let i = 0; i < slots.length - 1; i++) {
      const currentSlot = moment(slots[i], "h:mm A");
      const nextSlot = moment(slots[i + 1], "h:mm A");

      const diffInMinutes = nextSlot.diff(currentSlot, 'minutes');

      // If the difference between two consecutive slots is greater than the expected interval
      if (diffInMinutes > slotInterval) {
        let missingTime = moment(currentSlot).add(slotInterval, 'minutes');

        // Keep adding slots until we reach the next available slot
        while (missingTime.isBefore(nextSlot)) {
          missingSlots.push(missingTime.format("h:mm A"));
          missingTime = missingTime.add(slotInterval, 'minutes');
        }
      }
    }

    return missingSlots;
  };

  // Function to check slot availability based on missing slots
  const checkSlotAvailability = (selectedSlot, missingSlots) => {
    const selectedSlotTime = moment(selectedSlot, "h:mm A");
    const deliveryEndTime = moment(selectedSlotTime).add(deliveryDurationInMinutes, 'minutes'); // End time for delivery

    // Check if any missing slot falls between the selected slot and the delivery end time
    const impactedMissingSlot = missingSlots.find(missingSlot => {
      const missingSlotTime = moment(missingSlot, "h:mm A");
      return missingSlotTime.isBetween(selectedSlotTime, deliveryEndTime);
    });

    if (impactedMissingSlot) {
      return `At this time slot (${selectedSlot}), your delivery may be delayed or incomplete due to the missing time slot (${impactedMissingSlot}). You can choose another available slot.`;
    } else {
      return `Slot (${selectedSlot}) is available for delivery.`;
    }
  };

  // Example usage
  const missingSlots = findMissingSlots(availableSlots); // Find missing slots dynamically


  const selectedSlot = "12:30 PM"; // Slot selected by the user
  const message = checkSlotAvailability(selectedSlot, missingSlots); // Check availability


}, []); // Empty array to ensure the effect runs only once






function convertTo24HourFormat(time) {
  const date = selectDate.toDate ? selectDate.toDate() : selectDate;
  const [timePart, modifier] = time.split(' ');
  let [hours, minutes] = timePart.split(':').map(Number);

  // Adjust for AM/PM
  if (modifier === 'PM' && hours !== 12) {
    hours += 12;
  }
  if (modifier === 'AM' && hours === 12) {
    hours = 0; // 12:00 AM = midnight
  }

  // If end time is 12:00 AM, push to next day
  if (hours === 0 && modifier === 'AM') {
    date.setDate(date.getDate() + 1); // move to next day
  }

  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes);
}

function convertTo24HourFormatWithoutNextDay(time) {
  const date = selectDate.toDate ? selectDate.toDate() : selectDate;
  const [timePart, modifier] = time.split(' ');
  let [hours, minutes] = timePart.split(':').map(Number);

  // Adjust for AM/PM
  if (modifier === 'PM' && hours !== 12) {
    hours += 12;
  }
  if (modifier === 'AM' && hours === 12) {
    hours = 0; // 12:00 AM = midnight
  }


  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes);
}

function convertTo24HourFormatForFutureDate(time) {
  // Add one day to the selected date using Day.js
  const nextDay = selectDate.add(1, 'day');

  // Extract time and AM/PM modifier
  const [timePart, modifier] = time.split(' ');
  let [hours, minutes] = timePart.split(':').map(Number);

  // Convert to 24-hour format
  if (modifier === 'PM' && hours !== 12) {
    hours += 12;
  }
  if (modifier === 'AM' && hours === 12) {
    hours = 0;
  }

  // Convert nextDay to a Date object for time manipulation
  const date = nextDay.toDate();
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes);
}


  
  // Function to round the time based on the interval (e.g., 20 minutes)
  function roundToInterval(date, interval) {
    // const minutes = Math.round(date.getMinutes() / interval) * interval;
    // return new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), minutes);
    const minutes = Math.ceil(date.getMinutes() / interval) * interval; // round up to the next interval
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), minutes);
  }
  
  // Adjust the time status and return rounded end time for DB
  const checkSlotStatus = (selectedTime, duration, availableSlots, bookedSlots, interval,nextDayAvailableSlots,nextDayBookedSlots) => {
    if (!isSlotAtLeastAdvanceMinutes(selectedDateStr, selectedTime, Date.now(), MINIMUM_ADVANCE_MINUTES)) {
      return "Booking must be made at least 2 hours in advance. Please select a later time slot.";
    }

    const selectedStartTime = roundToInterval(convertTo24HourFormat(selectedTime), interval);
    const selectedEndTime = new Date(selectedStartTime.getTime() + duration * 60000);
    const adjustedEndTime = roundToInterval(new Date(selectedEndTime), interval);
    function getEndOfDay(selectedStartTime) {
      const endOfDay = new Date(selectedStartTime);
      endOfDay.setHours(23, 59, 59, 999); // Set time to 11:59:59 PM
      return endOfDay;
    }
   
    // const latestAvailableTime = convertTo24HourFormat("8:00 PM");
    const endTime=formatTime(endTimeForSpecificDock)
    // const latestAvailableTime = convertTo24HourFormat(endTime);
    const latestAvailableTime = (  Number(startTimeForSpecificDock)===0 && endTimeForSpecificDock === 24)
  ? new Date(selectedStartTime).setHours(23, 59, 59, 999) // 11:59:59 PM on the same day
  : convertTo24HourFormat(endTime);
  const selectedDay = selectedStartTime.getDate();
const adjustedEndDay = adjustedEndTime.getDate();
const isNextDay = ( Number(startTimeForSpecificDock)===0 && endTimeForSpecificDock === 24) && (adjustedEndDay > selectedDay);

   
    if (!isNextDay && (adjustedEndTime > latestAvailableTime)) {
        return `Unavailable: The selected delivery time goes beyond ${endTime}, ending at ${adjustedEndTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please decrease the quantity or select an earlier slot.`;
    }

    
  if (isNextDay) {

    for (let bookedSlot of bookedSlots) {
      const [bookedStart, bookedEnd] = bookedSlot.split('-').map(time => convertTo24HourFormatWithoutNextDay(time.trim()));
     const adjustedEndTimeToEndOfDay = getEndOfDay(selectedStartTime); // 11:59
    
      if ( selectedStartTime < bookedEnd && adjustedEndTimeToEndOfDay > bookedStart) {
         return `Unavailable: The selected slot overlaps with an existing booking from ${bookedStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${bookedEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Your selected delivery requires ${Math.round(duration)} minutes, finishing around ${adjustedEndTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please select a different slot or reduce the quantity.`;
      }
  }


    for (let bookedSlot of nextDayBookedSlots) {
     
      const [bookedStart, bookedEnd] = bookedSlot.split('-').map(time => convertTo24HourFormatForFutureDate(time.trim()));
      if (selectedStartTime < bookedEnd && adjustedEndTime > bookedStart) {
       
        return `Unavailable: Overlaps with next day's booking from ${bookedStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${bookedEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
      }
    }
  }

  if(isNextDay)
    {



      for (let availableSlot of nextDayAvailableSlots) {
          const availableTime = roundToInterval(convertTo24HourFormat(availableSlot), interval);
         
          if (selectedStartTime.getTime() === availableTime.getTime()) {
              return "Available";
          }
      }
    }


    for (let bookedSlot of bookedSlots) {
        const [bookedStart, bookedEnd] = bookedSlot.split('-').map(time => convertTo24HourFormat(time.trim()));
        if (selectedStartTime < bookedEnd && adjustedEndTime > bookedStart) {
          return `Unavailable: The selected slot overlaps with an existing booking from ${bookedStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${bookedEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Your selected delivery requires ${Math.round(duration)} minutes, finishing around ${adjustedEndTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please select a different slot or reduce the quantity.`;
        }
    }

    // Check overlaps against fixed breaks and Admin blocked slots
    const reqStartMin = selectedStartTime.getHours() * 60 + selectedStartTime.getMinutes();
    const reqEndMin = isNextDay
      ? 1440
      : adjustedEndTime.getHours() * 60 + adjustedEndTime.getMinutes();
    const allTodayBlocks = [...(fixedBreaks || []), ...(blockedSlots || [])];
    for (const blk of allTodayBlocks) {
      if (blk?.status === "Inactive") continue;
      const blkStart = parseTimeLabelToMinutes(blk?.startTime);
      const blkRawEnd = parseTimeLabelToMinutes(blk?.endTime);
      const blkEnd = blkRawEnd === 0 && blkStart !== null && blkStart >= 0 ? 1440 : blkRawEnd;
      if (blkStart !== null && blkEnd !== null && reqStartMin < blkEnd && reqEndMin > blkStart) {
        return `Unavailable: The selected delivery overlaps with ${blk.reason} (${blk.startTime} - ${blk.endTime}).`;
      }
    }

    if (isNextDay) {
      const nextDayEndMin = adjustedEndTime.getHours() * 60 + adjustedEndTime.getMinutes();
      const allNextDayBlocks = [...(fixedBreaks || []), ...(nextDayBlockedSlots || [])];
      for (const blk of allNextDayBlocks) {
        if (blk?.status === "Inactive") continue;
        const blkStart = parseTimeLabelToMinutes(blk?.startTime);
        const blkRawEnd = parseTimeLabelToMinutes(blk?.endTime);
        const blkEnd = blkRawEnd === 0 && blkStart !== null && blkStart >= 0 ? 1440 : blkRawEnd;
        if (blkStart !== null && blkEnd !== null && 0 < blkEnd && nextDayEndMin > blkStart) {
          return `Unavailable: The selected delivery overlaps with next day's ${blk.reason} (${blk.startTime} - ${blk.endTime}).`;
        }
      }
    }

  
   
 for (let availableSlot of availableSlots) {
          const availableTime = roundToInterval(convertTo24HourFormat(availableSlot), interval);
          
          if (selectedStartTime.getTime() === availableTime.getTime()) {
              return "Available";
          }
      }

    return "Unavailable";
};




  const handleBookSlot = async () => {
    const slotInterval = timeSlotInterval; // Interval between slots in minutes
  const deliveryDurationInMinutes = selectedOption==="bin" ? noOfBins*binTime:noOfPallets*palletTime ; // Delivery duration in minutes

    dispatch(setLoader(true))
    if (!selectedSlot || !selectedOption==="" || supplierDescription==="" || selectedVehicleMode==="" || selectedVehicleType==="" || selectedVehicleMode===null || selectedVehicleType===null) {
      
      toast.error("Please fill in all fields.");
      
      return;
    }

 if(selectedOption){
  if(selectedOption==="bin" && (noOfBins===0 || noOfBins==="0" || noOfBins==="" || noOfBins===null || noOfBins===undefined)){
    toast.error("Please fill Bin field.");
    return
  }
  if(selectedOption==="pallet" && (noOfPallets===0 || noOfPallets==="0" || noOfPallets==="" || noOfPallets===null || noOfPallets===undefined)){
    toast.error("Please fill Pallet field.");
    return
  }
 }
    if (!isSlotAtLeastAdvanceMinutes(selectedDateStr, selectedSlot, Date.now(), MINIMUM_ADVANCE_MINUTES)) {
      dispatch(setLoader(false));
      toast.error("Booking must be made at least 2 hours in advance. Please select a later time slot.");
      return;
    }

    const availableSlots = filterAvailableSlots(timeSlots, arrayOfStartTime, blockedSlots, selectedDateStr);
    
    const nextDateStr = moment(selectedDateStr, "YYYY-MM-DD").add(1, "day").format("YYYY-MM-DD");
    const nextDayAvailableSlots=filterAvailableSlots(timeSlotsForFuture,arrayOfNextDayStartTime,nextDayBlockedSlots, nextDateStr)

   

    const bookingStatus=checkSlotStatus(selectedSlot,deliveryDurationInMinutes,availableSlots,arrayOfStartTime,slotInterval,nextDayAvailableSlots,arrayOfNextDayStartTime)
  
    const selectedStartTime = roundToInterval(convertTo24HourFormat(selectedSlot), slotInterval);
    const selectedEndTime = new Date(selectedStartTime.getTime() +deliveryDurationInMinutes * 60000);
    const adjustedEndTime = roundToInterval(new Date(selectedEndTime), slotInterval);
if(bookingStatus!=="Available"){

  setIsModalOpen(!isModalOpen)
  setConfirmSlotBookedDetails(`<p class="text-red-500">${bookingStatus}</p>`);

  // toast.error(bookingStatus)
  return
}
    try {
      const token = localStorage.getItem("accessToken");
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/book-slot`,
        {
          startDate: selectDate.format("YYYY-MM-DD"),
          startTime: selectedSlot,
          supplier_type: selectedOption,
          number: selectedOption === "bin" ? noOfBins : noOfPallets,
          supplierName: localStorage.getItem("supplier_name"),
          supplierDescription,
          warehouse:
            selectedWarehouse.toLowerCase() === "select warehouse"
              ? null
              : selectedWarehouse,
          doc_type:selectedDocTypeOption,
          vehicleNumber:vehicleNumber,
          vehicleType:selectedVehicleType,
          vehicleMode:selectedVehicleMode
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      // const bookedSlotId = response.data.slot.slotId;
      // setSlotId(bookedSlotId);
      // setMessage(response.data.message);
      setError("");
      const extraMinutes = Math.round((adjustedEndTime - selectedEndTime) / 60000);
      
    
      setIsModalOpen(!isModalOpen)
     
     setConfirmSlotBookedDetails(
      `<p>Slot successfully booked!</p>
       <ul>
         <li>- Start Time: ${selectedStartTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</li>
         <li>- Delivery Duration: ${Math.round(deliveryDurationInMinutes)} minutes</li>
         <li>- Estimated End Time: ${selectedEndTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</li>
         ${
           adjustedEndTime.getTime() !== selectedEndTime.getTime()
             ? `<li>- Adjusted End Time: ${adjustedEndTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</li>
                <li>- Grace: ${extraMinutes} min extra</li>`
             : ""
         }
       </ul>`
    );
    
      await Promise.all([
        fetchAvailableSlotsFromServer(false),
        fetchBookedSlots(),
        fetchBookedSlotsForNextDay(),
      ]);

      // Reset form fields
      setView("slots");
      setSelectedSlot(null);
      setSupplierDescription("");
      setNoOfBins(0);
      setNoOfPallets(0);
      setSelectedVehicleMode(null)
      setSelectedVehicleType(null)
      dispatch(setLoader(false))
    } catch (error) {
      console.error("Error booking slot:", error.response ? error.response.data : error.message);
      const errMsg = error.response?.data?.message || "Error booking slot";
      toast.error(errMsg);
      if (
        error.response?.status === 409 ||
        /already booked|conflicts with existing booking|not available/i.test(errMsg)
      ) {
        setView("slots");
        setSelectedSlot(null);
        await Promise.all([
          fetchAvailableSlotsFromServer(false),
          fetchBookedSlots(),
          fetchBookedSlotsForNextDay(),
        ]);
      }
      dispatch(setLoader(false))
    }
  };

  const renderSlotsView = () => (
    <div className="w-full p-4 flex flex-col overflow-y-auto ">
  
<div className="relative mb-3">
  <button
    className="p-2 font-medium text-lg rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between text-black w-full hover:cursor-pointer"
    onClick={() => setIsWarehouseDropdownOpen((prev) => !prev)}
  >
    {selectedWarehouse || "Select Warehouse"}
    <ArrowDropDown/>
  </button>

  {isWarehouseDropdownOpen && (
    <ul
      onMouseLeave={() => setIsWarehouseDropdownOpen(false)}
      className="absolute bg-white border-2 border-orange-600 rounded-md w-full mt-2 z-20"
    >
      {docTypesLoading ? (
        <li className="p-2 text-gray-500 text-sm">Loading warehouses...</li>
      ) : docTypesError ? (
        <li className="p-2 text-red-600 text-sm">{docTypesError}</li>
      ) : warehouses.length === 0 ? (
        <li className="p-2 text-gray-500 text-sm">No warehouses available</li>
      ) : (
        warehouses.map((wh) => (
          <li
            key={wh.name}
            className="p-2 cursor-pointer hover:bg-orange-500 text-black"
            onClick={() => handleChangeWarehouse(wh.name)}
          >
            {wh.name}
          </li>
        ))
      )}
    </ul>
  )}
</div>

<div className="relative  ">
  <button
    className="p-2 font-medium text-lg rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between text-black w-full hover:cursor-pointer"
    onClick={() => setIsDropdownOpen((prev) => !prev)}
   
  >
    {selectedDocTypeOption || "Select Dock Type"}
    <ArrowDropDown/>
  </button>

  {isDropdownOpen && (
    <ul
    onMouseLeave={() => setIsDropdownOpen(false)} // Properly handle mouse leave
    className="absolute bg-white border-2 border-orange-600 rounded-md w-48 mt-2 z-10">
      {docTypesLoading ? (
        <li className="p-2 text-gray-500 text-sm">Loading document types...</li>
      ) : docTypesError ? (
        <li className="p-2 text-red-600 text-sm">{docTypesError}</li>
      ) : warehouses.length > 0 && selectedWarehouse.toLowerCase() === "select warehouse" ? (
        <li className="p-2 text-gray-500 text-sm">Please select a warehouse first</li>
      ) : docTypeOptions.length === 0 ? (
        <li className="p-2 text-gray-500 text-sm">No document types available</li>
      ) : (
        docTypeOptions.map((doc) => (
          <li
            key={doc.name}
            className={`p-2 cursor-pointer ${
              doc.isEnable ? "hover:bg-orange-500 text-black" : "text-gray-400 cursor-not-allowed"
            }`}
            onClick={() => doc.isEnable && handleChangeDoctypeOption(doc.name)}
          >
            {doc.name}
          </li>
        ))
      )}
    </ul>
  )}
</div>

      <div className="flex-shrink-0">
        <h2 className="text-lg lg:text-xl font-bold mb-4 text-gray-700">
          Available Time Slots for{" "}
          {selectDate ? selectDate.format("DD MMMM YYYY") : "No date selected"}
        </h2>
        <div className="flex flex-col space-y-2">
        {supplierWindow && supplierWindow.isEnabled === false ? (
          <div className="w-full p-6 rounded-lg bg-red-50 border border-red-200 text-red-700 text-center font-semibold">
            Booking permission is currently disabled for your account. Please contact Admin.
          </div>
        ) : supplierWindow &&
          Array.isArray(supplierWindow.allowedDays) &&
          !supplierWindow.allowedDays.includes(
            moment(selectDate.toDate ? selectDate.toDate() : selectDate).format("dddd")
          ) ? (
          <div className="w-full p-6 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-center font-semibold">
            Bookings are not permitted on{" "}
            {moment(selectDate.toDate ? selectDate.toDate() : selectDate).format("dddd")} for your account.
          </div>
        ) : slotsLoading ? (
          <div className="w-full h-full flex items-center justify-center p-10 text-base font-medium text-gray-500">
            Loading available slots...
          </div>
        ) : slotsError ? (
          <div className="w-full p-6 rounded-lg bg-red-50 border border-red-200 text-red-700 text-center font-medium">
            {slotsError}
          </div>
        ) : selectedDocTypeOption.toLowerCase() === "select doc type" ? (
          <div className="w-full p-8 text-center text-gray-500 border border-dashed border-gray-200 rounded-lg">
            Please select a warehouse and DOC type to view available slots.
          </div>
        ) : backendSlots.length > 0 || timeSlots.length > 0 ? (() => {
          const customDuration = Number(supplierWindow?.slotDuration);
          const interval =
            customDuration >= 5 && customDuration <= 60
              ? customDuration
              : Number(timeSlotInterval) || 30;

          if (backendSlots.length > 0) {
            // Hide already-booked slots from the supplier's selectable slot list
            const visibleSlots = backendSlots.filter((slotItem) => slotItem.status !== "booked");
            const selectableCount = backendSlots.filter(
              (slotItem) =>
                slotItem.status === "available" &&
                slotItem.available &&
                isSlotAtLeastAdvanceMinutes(
                  selectedDateStr,
                  slotItem.time,
                  nowMs,
                  MINIMUM_ADVANCE_MINUTES
                )
            ).length;

            return (
              <>
                {selectableCount === 0 && (
                  <div className="w-full flex flex-col items-center justify-center p-5 gap-3 text-center bg-gray-50 border border-gray-200 rounded-lg">
                    <span className="text-lg font-bold text-gray-700">
                      No Available Slots for the Selected Date.
                    </span>
                    {nextAvailableDate && (
                      <button
                        type="button"
                        onClick={() => dispatch(setCalendarSelectedDate(dayjs(nextAvailableDate)))}
                        className="px-4 py-2 rounded-lg text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white shadow-sm"
                      >
                        View Available Slots on{" "}
                        {moment(nextAvailableDate, "YYYY-MM-DD").format("DD MMM YYYY")}
                      </button>
                    )}
                  </div>
                )}
                {visibleSlots.map((slotItem) => {
                  const time = slotItem.time;
                  const slotRangeLabel = slotItem.label || time;
                  if (slotItem.status === "blocked") {
                    const tooltipText = slotItem.description
                      ? `${slotItem.reason}: ${slotItem.description}`
                      : slotItem.reason;
                    return (
                      <div key={time} className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled
                          title={tooltipText}
                          className="flex-1 bg-red-50 border border-red-200 text-red-700 p-2 rounded-lg text-sm lg:text-base cursor-not-allowed text-left flex justify-between items-center"
                        >
                          <span>{slotRangeLabel}</span>
                          <span className="font-medium">Unavailable ({slotItem.reason})</span>
                        </button>
                        <button
                          type="button"
                          title="View block details"
                          onClick={() =>
                            setBlockInfoPopup({
                              slotRange: slotRangeLabel,
                              reason: slotItem.reason,
                              description: slotItem.description || "No additional remarks provided.",
                            })
                          }
                          className="px-2.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold"
                        >
                          i
                        </button>
                      </div>
                    );
                  }

                  const isClientAdvanceOk = isSlotAtLeastAdvanceMinutes(
                    selectedDateStr,
                    time,
                    nowMs,
                    MINIMUM_ADVANCE_MINUTES
                  );
                  if (slotItem.status === "advance_restricted" || !isClientAdvanceOk) {
                    return (
                      <button
                        key={time}
                        type="button"
                        disabled
                        title="Booking must be made at least 2 hours in advance. Please select a later time slot."
                        className="bg-amber-50 border border-amber-200 text-amber-700 p-2 rounded-lg text-sm lg:text-base cursor-not-allowed text-left flex justify-between items-center"
                      >
                        <span>{slotRangeLabel}</span>
                        <span className="font-medium">Unavailable (Min 2h advance)</span>
                      </button>
                    );
                  }

                  if (!slotItem.available) {
                    return null;
                  }

                  return (
                    <button
                      key={time}
                      type="button"
                      className="bg-gray-200 text-gray-700 p-2 rounded-lg hover:bg-gray-300 text-sm lg:text-base flex justify-between items-center"
                      onClick={() => handleSlotClick(time)}
                    >
                      <span>{slotRangeLabel}</span>
                      <span className="text-green-700 font-medium">Available</span>
                    </button>
                  );
                })}
              </>
            );
          }

          return (
            <>
              {filteredAvailableSlots.length === 0 && (
                <div className="w-full flex flex-col items-center justify-center p-5 gap-3 text-center bg-gray-50 border border-gray-200 rounded-lg">
                  <span className="text-lg font-bold text-gray-700">
                    No Available Slots for the Selected Date.
                  </span>
                </div>
              )}
              {timeSlots.map((time) => {
                const startMin = parseTimeLabelToMinutes(time);
                const endLabel =
                  startMin !== null ? formatMinutesToLabel(startMin + interval) : "";
                const slotRangeLabel = endLabel ? `${time} – ${endLabel}` : time;
                const blockInfo = findBlockForSlot(time, interval, fixedBreaks, blockedSlots);
                const isAdvanceEligible = isSlotAtLeastAdvanceMinutes(
                  selectedDateStr,
                  time,
                  nowMs,
                  MINIMUM_ADVANCE_MINUTES
                );
                const isAvailable = filteredAvailableSlots.includes(time);

                if (blockInfo) {
                  const tooltipText = blockInfo.description
                    ? `${blockInfo.reason}: ${blockInfo.description}`
                    : blockInfo.reason;
                  return (
                    <div key={time} className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled
                        title={tooltipText}
                        className="flex-1 bg-red-50 border border-red-200 text-red-700 p-2 rounded-lg text-sm lg:text-base cursor-not-allowed text-left flex justify-between items-center"
                      >
                        <span>{slotRangeLabel}</span>
                        <span className="font-medium">Unavailable ({blockInfo.reason})</span>
                      </button>
                      <button
                        type="button"
                        title="View block details"
                        onClick={() =>
                          setBlockInfoPopup({
                            slotRange: slotRangeLabel,
                            reason: blockInfo.reason,
                            description: blockInfo.description || "No additional remarks provided.",
                          })
                        }
                        className="px-2.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold"
                      >
                        i
                      </button>
                    </div>
                  );
                }

                if (!isAdvanceEligible) {
                  const advanceMsg =
                    "Booking must be made at least 2 hours in advance. Please select a later time slot.";
                  return (
                    <button
                      key={time}
                      type="button"
                      disabled
                      title={advanceMsg}
                      className="bg-amber-50 border border-amber-200 text-amber-700 p-2 rounded-lg text-sm lg:text-base cursor-not-allowed text-left flex justify-between items-center"
                    >
                      <span>{slotRangeLabel}</span>
                      <span className="font-medium">Unavailable (Min 2h advance)</span>
                    </button>
                  );
                }

                if (!isAvailable) {
                  return null;
                }

                return (
                  <button
                    key={time}
                    type="button"
                    className="bg-gray-200 text-gray-700 p-2 rounded-lg hover:bg-gray-300 text-sm lg:text-base flex justify-between items-center"
                    onClick={() => handleSlotClick(time)}
                  >
                    <span>{slotRangeLabel}</span>
                    <span className="text-green-700 font-medium">Available</span>
                  </button>
                );
              })}
            </>
          );
        })() : (
          <div className="w-full h-full flex flex-col items-center justify-center p-10 gap-3 text-center">
            <span className="text-2xl font-bold">No Available Slots for the Selected Date.</span>
            {nextAvailableDate && (
              <button
                type="button"
                onClick={() => dispatch(setCalendarSelectedDate(dayjs(nextAvailableDate)))}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white shadow-sm"
              >
                View Available Slots on {moment(nextAvailableDate, "YYYY-MM-DD").format("DD MMM YYYY")}
              </button>
            )}
          </div>
        )}
        </div>
      </div>
      {isModalOpen  && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <div className="bg-white w-96 p-6 rounded-lg shadow-lg animate-scaleIn">
      <h2 className="text-2xl font-semibold text-gray-800 mb-4">Slot Booked Details</h2>
      <div
  className="text-gray-600 mb-6"
  dangerouslySetInnerHTML={{ __html: confirmSlotBookedDetails }}
></div>
      <div className="flex justify-end gap-4">
        <button
          type="button"
          onClick={() => setIsModalOpen(false)}
          className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition"
        >
          Okay
        </button>
       
      </div>
    </div>
  </div>
)}

    </div>
  );

  const renderBookingView = () => (
    <div className="w-full p-4 flex flex-col overflow-auto scrollbar-thin ">
      <div className="flex-shrink-0 mb-4">
        <h2 className="text-lg lg:text-xl font-bold mb-2 text-gray-700">
          Booking Details
        </h2>
        <p className="text-gray-600 mb-2">Selected Time: {selectedSlot}</p>
      </div>
      <div className="flex flex-col space-y-4">
        
        <div className="flex flex-col">
          <label className="text-gray-700 font-medium text-sm lg:text-base">
            Supplier Notes
          </label>
          <textarea
      ref={textAreaRef}
      className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base min-h-8 resize-none overflow-hidden"
      value={supplierDescription}
      onChange={(e) => setSupplierDescription(e.target.value)}
    />

        </div>
    <div className="flex flex-col" >
    <label className="text-gray-700 font-medium text-sm lg:text-base">
    Vehicle number
          </label>
       
          <input
            
            className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
            value={vehicleNumber}
            onChange={(e) => setVehicleNumber(formatVehicleNumber(e.target.value))}
            min="1"
          />
    </div>
    <div className="flex flex-col" >
    <label className="text-gray-700 font-medium text-sm lg:text-base">
   Vehicle Type
          </label>
       
          <Dropdown
        options={vehicleTypeOption}
        selectedOption={selectedVehicleType}
        onSelect={setSelectedVehicleType}
        placeholder="Select Vehicle Type"
      />
    </div>
    <div className="flex flex-col" >
    <label className="text-gray-700 font-medium text-sm lg:text-base">
   Vehicle Type
          </label>
       
          <Dropdown
        options={vehicleModeOption}
        selectedOption={selectedVehicleMode}
        onSelect={setSelectedVehicleMode}
        placeholder="Select Vehicle Mode"
      />
    </div>
<div className="">
      {/* Radio Button Group */}
      <div className="flex flex-col mb-4">
        
        <div className="flex gap-4 mt-2">
          <label className="flex items-center">
            <input
              type="radio"
              name="option"
              value="bin"
              checked={selectedOption === "bin"}
              onChange={() => setSelectedOption("bin")}
              className="mr-2"
            />
            Bin
          </label>
          <label className="flex items-center">
            <input
              type="radio"
              name="option"
              value="pallet"
              checked={selectedOption === "pallet"}
              onChange={() => setSelectedOption("pallet")}
              className="mr-2"
            />
            Pallet
          </label>
        </div>
      </div>

      {/* Conditionally Render the Input Field */}
      {selectedOption === "bin" && (
        <div className="flex flex-col">
          <label className="text-gray-700 font-medium text-sm lg:text-base">
            Number of Bins
          </label>
          <input
            type="number"
            className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
            value={noOfBins}
            onChange={(e) => setNoOfBins(e.target.value)}
            min="1"
          />
        </div>
      )}

      {selectedOption === "pallet" && (
        <div className="flex flex-col">
          <label className="text-gray-700 font-medium text-sm lg:text-base">
            Number of Pallets
          </label>
          <input
            type="number"
            className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
            value={noOfPallets}
            onChange={(e) => setNoOfPallets(e.target.value)}
            min="1"
          />
        </div>
      )}
    </div>

        <div className="flex space-x-2">
          <button
            className="bg-gray-600 hover:bg-gray-500 text-white py-2 px-4 rounded-lg text-sm lg:text-base"
            onClick={() => {
              dispatch(setLoader(true))
              setView("slots");
              setSelectedSlot(null);
              setSupplierDescription("");
              setNoOfBins(0);
              setNoOfPallets(0);
              setSelectedOption("")
              setSelectedVehicleMode(null)
              setSelectedVehicleType(null)
              dispatch(setLoader(false))
              setSelectedDocTypeOption("Select Doc Type")
              setTimeout(() => {
                dispatch(setLoader(false))
              }, 3000);
              return
            }}
          >
            Back to Slots
          </button>
          <button
            className="bg-orange-600 hover:bg-orange-500 text-white py-2 px-4 rounded-lg text-sm lg:text-base"
            onClick={handleBookSlot}
          >
            Book Slot
          </button>
        </div>
        {error && <div className="text-red-600 mt-2">{error}</div>}
        {message && <div className="text-green-600 mt-2">{message}</div>}
      </div>
      {isModalOpen  && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <div className="bg-white w-96 p-6 rounded-lg shadow-lg animate-scaleIn">
      <h2 className="text-2xl font-semibold text-gray-800 mb-4">Slot Booked Details</h2>
      <div
  className="text-gray-600 mb-6"
  dangerouslySetInnerHTML={{ __html: confirmSlotBookedDetails }}
></div>
      <div className="flex justify-end gap-4">
        <button
          type="button"
          onClick={() => setIsModalOpen(false)}
          className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition"
        >
          Okay
        </button>
       
      </div>
    </div>
  </div>
)}
    </div>
  );

  return (
    <div className="flex justify-center items-center mb-10 bg-white p-8">
      <div className="w-full max-w-6xl h-[600px] bg-gray-100 p-6 rounded-lg shadow-lg flex overflow-hidden">
        <div className="w-1/2 p-4 flex flex-col">
          <div className="flex-shrink-0">
            <h1 className="text-xl lg:text-2xl font-bold mb-4 text-gray-700">
              Appointment Details
            </h1>
            <div className="flex-grow">
              <Calendar />
            </div>
          </div>
        </div>
        <div className="w-px bg-gray-300 mx-4"></div>
        {view === "slots" || selectedDocTypeOption==="" || selectedDocTypeOption.toLocaleLowerCase()==="select doc type" ? renderSlotsView() : renderBookingView()}
        {blockInfoPopup && (
          <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
            <div className="bg-white w-96 p-5 rounded-lg shadow-lg flex flex-col gap-3">
              <h3 className="text-lg font-bold text-gray-800">Slot Unavailable</h3>
              <p className="text-sm text-gray-700">
                <strong>Time Slot:</strong> {blockInfoPopup.slotRange}
              </p>
              <p className="text-sm text-red-700">
                <strong>Reason:</strong> {blockInfoPopup.reason}
              </p>
              <p className="text-sm text-gray-600">
                <strong>Remarks:</strong> {blockInfoPopup.description}
              </p>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setBlockInfoPopup(null)}
                  className="px-4 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-md text-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SupplierDashboard;
