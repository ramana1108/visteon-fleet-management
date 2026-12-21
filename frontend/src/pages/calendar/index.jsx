import React, { useEffect, useState } from 'react';
import moment from 'moment';
import { Scheduler, MonthView, Appointments, Toolbar, DateNavigator, DayView, WeekView } from '@devexpress/dx-react-scheduler-material-ui';
import Paper from '@mui/material/Paper';
import { Dialog, DialogActions, DialogContent, DialogTitle, Button, IconButton } from '@mui/material';
import { ViewState } from '@devexpress/dx-react-scheduler';
import axios from 'axios';
import { useDispatch, useSelector } from 'react-redux';
import { setLoader } from '../../utils/redux/loaderSlice';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { ArrowDropDown, Textsms } from '@mui/icons-material';
import { FaRegClock, FaStickyNote } from 'react-icons/fa';
import toast from 'react-hot-toast';
import {
  BLOCK_REASONS,
  FIXED_BREAK_DEFAULTS,
  generateHalfHourTimeOptions,
  parseConfigurationResponse,
  parseTimeLabelToMinutes,
} from '../../utils/utils';


const CalendarSchedule = () => {
  const [slotData, setSlotData] = useState([]);
  const today = useSelector((state) => state.calendar.today);
  const [currentDate, setCurrentDate] = useState(moment().format('YYYY-MM-DD'));
  const [selectedAppointment, setSelectedAppointment] = useState(null); 
  const [openModal, setOpenModal] = useState(false); 
  const token = localStorage.getItem("accessToken");
const [view,setView]=useState("day")
const [configurationData, setConfigurationData] = useState(null); // Store fetched configuration data
const [docTypeOptions,setDocTypeOptions]=useState([])
const [docTypesLoading, setDocTypesLoading] = useState(true);
const [docTypesError, setDocTypesError] = useState("");
// const [selectedDocTypeOption,setSelectedDocTypeOption]=useState("Select Doc Type")
// const handleChangeDoctypeOption=(selectedDocType)=>{
// setSelectedDocTypeOption(selectedDocType)
// }
const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
const [selectedDocTypeOption, setSelectedDocTypeOption] = React.useState("");
const [startTimeForSpecificDock,setStartTimeForSpecificDock]=useState("")
const [endTimeForSpecificDock,setEndTimeForSpecificDock]=useState("")

// Block Time Management state
const startTimeOptions = generateHalfHourTimeOptions(0, 23 * 60 + 30);
const endTimeOptions = [...generateHalfHourTimeOptions(30, 23 * 60 + 30), "12:00 AM"];
const [suppliersList, setSuppliersList] = useState([]);
const [warehousesList, setWarehousesList] = useState([]);
const [blockedSlots, setBlockedSlots] = useState([]);
const [blocksLoading, setBlocksLoading] = useState(false);
const [savingBlock, setSavingBlock] = useState(false);
const [fixedBreaks, setFixedBreaks] = useState(FIXED_BREAK_DEFAULTS);

// Create / Edit Form state
const [blockReasonCategory, setBlockReasonCategory] = useState("Maintenance");
const [blockCustomReason, setBlockCustomReason] = useState("");
const [blockScope, setBlockScope] = useState("global");
const [blockSupplierId, setBlockSupplierId] = useState("");
const [blockWarehouse, setBlockWarehouse] = useState("");
const [blockDockScope, setBlockDockScope] = useState("all");
const [blockDocType, setBlockDocType] = useState("");
const [blockDate, setBlockDate] = useState(moment().format("YYYY-MM-DD"));
const [blockStartTime, setBlockStartTime] = useState("10:00 AM");
const [blockEndTime, setBlockEndTime] = useState("12:00 PM");
const [blockStatus, setBlockStatus] = useState("Active");
const [blockDescription, setBlockDescription] = useState("");
const [editingBlockId, setEditingBlockId] = useState(null);
const [blockFormError, setBlockFormError] = useState("");
const [conflictWarning, setConflictWarning] = useState(null);
const [deleteTargetBlock, setDeleteTargetBlock] = useState(null);

// Right Panel Search & Filter state
const [filterSearch, setFilterSearch] = useState("");
const [filterDate, setFilterDate] = useState("");
const [filterSupplier, setFilterSupplier] = useState("");
const [filterDock, setFilterDock] = useState("");
const [filterStatus, setFilterStatus] = useState("");
const handleChangeDoctypeOption = (value) => {
  setSelectedDocTypeOption(value);
  setIsDropdownOpen(false); // Close dropdown after selection
};

const [startDayHour, setStartDayHour] = useState(7); // Default to 7 AM
  const [endDayHour, setEndDayHour] = useState(21); // Default to 9 PM

  useEffect(() => {

   
  
    const currentTime = moment(); // Current time
    const isToday =
      moment(currentDate).format("YYYY-MM-DD") ===
      moment(today).format("YYYY-MM-DD"); // Compare only dates, ignore time
  
   
    if (isToday) 
      {
     
    
      const currentTime = moment(); // Current time
      const currentHour = currentTime.hour(); // Get current hour
      const currentMinute = currentTime.minute(); // Get current minute
    
      // Adjust the current time to the nearest hour based on the minute
      const adjustedCurrentTime = moment(currentTime).set({
        minute: currentMinute >= 30 ? 0 : 0, // Round up/down minutes
        hour: currentMinute >= 30 ? currentHour + 1 : currentHour, // Increment hour if rounded up
      });
    
    
    
      console.log("adjustedCurrentTime",adjustedCurrentTime.hour())
      // If the current time is before 7 AM or after 8 PM, set default start and end time
      if (adjustedCurrentTime.hour() < startTimeForSpecificDock || adjustedCurrentTime.hour() >= endTimeForSpecificDock) {
        if(adjustedCurrentTime.hour()>=endTimeForSpecificDock)
        {
          setStartDayHour(Number(endTimeForSpecificDock)-3); // Start time at 7 AM
  
        setEndDayHour(endTimeForSpecificDock); // End time at 8 PM (20:00)
        }
        if(adjustedCurrentTime.hour()<startTimeForSpecificDock)
          {
            setStartDayHour(startTimeForSpecificDock); // Start time at 7 AM
    
          setEndDayHour(endTimeForSpecificDock); // End time at 8 PM (20:00)
          }
        
       
      } else {
        // If adjusted time is between 7 AM and 8 PM, calculate start and end time
        const beforeAdjustedTime3Hours = moment(adjustedCurrentTime).subtract(3, "hours");
        let endTime = moment(adjustedCurrentTime).add(3, "hours");
        let finalEndTime =endTime.hour();
        console.log("beforeAdjustedTime3Hours,endTime",endTime.hour(),beforeAdjustedTime3Hours.hour(),endTimeForSpecificDock)

        // Adjust end time if it goes beyond 8 PM
        if (endTime.hour() > endTimeForSpecificDock || (endTime.hour() === endTimeForSpecificDock && endTime.minute() > 0 )|| endTime.hour()<beforeAdjustedTime3Hours.hour()) {
          endTime.set({ hour: endTimeForSpecificDock, minute: 0 }); // Set end time to 8 PM
          finalEndTime=endTimeForSpecificDock===24?endTimeForSpecificDock:endTime.hour()
        }
    
        // Adjust start time if it goes before 7 AM
        if (
          beforeAdjustedTime3Hours.hour() < startTimeForSpecificDock ||
          (beforeAdjustedTime3Hours.hour() === startTimeForSpecificDock && beforeAdjustedTime3Hours.minute() < 0)
        ) {
          beforeAdjustedTime3Hours.set({ hour: startTimeForSpecificDock, minute: 0 }); // Set start time to 7 AM
        }
    
      
        console.log("setEndDayHour(endTime.hour())",endTime.hour(),endTime.hour()<beforeAdjustedTime3Hours.hour())

        setStartDayHour(beforeAdjustedTime3Hours.hour()); // Set precise start time
        setEndDayHour(finalEndTime); // Set precise end time
    
       
       
      }
  
      }

    else{
      // setStartDayHour(7)
      // setEndDayHour(20)
      setStartDayHour(startTimeForSpecificDock)
      setEndDayHour(endTimeForSpecificDock)
    }

    
  }, [currentDate, today,selectedDocTypeOption,startTimeForSpecificDock,endTimeForSpecificDock]);
  
  // Custom render function for the header cell to hide the date
  const HeaderCell = ({ children, ...restProps }) => {
    return <DayView.HeaderCell {...restProps} style={{ display: 'none' }} />;
  };

  const formatSlotData = (rawData) => {
    let schedulerFormattedData = [];
    
    const currentDate = moment().format('YYYY-MM-DD');
  
    rawData.forEach((item) => {
      const date = moment(item.date).format('YYYY-MM-DD');
  
      // For all dates (current, past, and future), show all slots
      item.slots.forEach((slot) => {
        const startDate = moment(`${date} ${slot.startTime}`, 'YYYY-MM-DD hh:mmA').format('YYYY-MM-DDTHH:mm');
        const endDate = moment(`${date} ${slot.endTime}`, 'YYYY-MM-DD hh:mmA').format('YYYY-MM-DDTHH:mm');
        const status = slot.status;
  
        const backgroundColor = status?.toLowerCase() === "shipment in transit" ? 'lightgrey' :
          status?.toLowerCase() === "gate entry in progress" ? 'yellow' :
          status?.toLowerCase() === "grn completed" ? 'lightgreen' :
          status?.toLowerCase() === "no show" ? 'red' :
          'lightgreen';
  
        schedulerFormattedData.push({
          startDate: startDate,
          endDate: endDate,
          startTime: slot.startTime,
          endTime: slot.endTime,
          title: (
            <>
              <div className='flex'>
                <span className="flex items-center">
                  <FaRegClock size={16} className="mr-2" />
                  {slot.startTime} - {slot.endTime}
                </span>
                <span className="mx-2">|</span>
                {slot.binOrPallet?.bin && (
                  <span className="flex items-center">
                    <span className="mr-2">Bin:</span> {slot.binOrPallet.bin} bins
                  </span>
                )}
                {slot.binOrPallet?.pallet && (
                  <span className="flex items-center">
                    <span className="mr-2">Pallet:</span> {slot.binOrPallet.pallet}
                  </span>
                )}
                {slot.status && (
                  <>
                    <span className="mx-2">|</span>
                    <span className="flex items-center">
                      Status: {slot.status==="No Show" ? "Vehicle not reported" :  slot.status }
                    </span>
                  </>
                )}
                {slot.description && (
                  <>
                    <span className="mx-2">|</span>
                    <span className="flex items-center">
                      <FaStickyNote size={16} className="mr-2" />
                      {slot.description}
                    </span>
                  </>
                )}
              </div>
            </>
          ),
          backgroundColor,
          slotDetails: slot,
        });
      });
    });
  
    // Sort the schedulerFormattedData array by startDate
    schedulerFormattedData.sort((a, b) => {
      return moment(a.startDate).diff(moment(b.startDate));
    });
  
    return schedulerFormattedData;
  };
  
  

  useEffect(() => {
    const fetchData = async () => {
      try {
        const month = moment(currentDate).month() + 1; // Get the current month (1-12)
        const year = moment(currentDate).year(); // Get the current year (e.g. 2024)

        const response = await axios.get(
          `${import.meta.env.VITE_API_URL}/api/get/monthData`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            params: {
              month: month,
              year: year,
              doc_type:selectedDocTypeOption.toLocaleLowerCase()==="select doc type"?null: selectedDocTypeOption
            },
          }
        );
  
        if (response && response.data) {
          const formattedData = formatSlotData(response.data.bookedSlots); 

          setSlotData(formattedData); 
          const selectedDock = docTypeOptions.find(
            (dock) => selectedDocTypeOption === dock.name
          );
        
          if (selectedDock) {
            setStartTimeForSpecificDock(selectedDock.startTime);

            const endTime=Number(selectedDock.endTime)+1
            setEndTimeForSpecificDock(endTime)
           
      
          }
        } else {
          console.error('No data received from API');
          const selectedDock = docTypeOptions.find(
            (dock) => selectedDocTypeOption === dock.name
          );
        
          if (selectedDock) {
            setStartTimeForSpecificDock(selectedDock.startTime);
            const endTime=Number(selectedDock.endTime)+1
            setEndTimeForSpecificDock(endTime)
          }
        }
      } catch (error) {
        console.error('Error fetching slot data:', error);
        const selectedDock = docTypeOptions.find(
          (dock) => selectedDocTypeOption === dock.name
        );
      
        if (selectedDock) {
          setStartTimeForSpecificDock(selectedDock.startTime);
          const endTime=Number(selectedDock.endTime)+1
          setEndTimeForSpecificDock(endTime)
        }
        if (error.response && error.response.status === 400) {
          // Token might be expired or invalid
          toast.error('Session expired. Please log in again.');
          window.location.href = "/login"; // Redirect to login page
        }
      }
    };
  
    fetchData();
  }, [currentDate, token,view,selectedDocTypeOption]); // Re-fetch data whenever `currentDate` changes
  
  // Handle date change when navigating
  const handleCurrentDateChange = (date) => {
    dispatch(setLoader(true))
    setCurrentDate(date); // Update the current date
    setTimeout(() => {
      dispatch(setLoader(false))
    }, 3000);
  };

  // Open modal when an appointment is clicked
  const handleAppointmentClick = (appointmentData) => {
    setSelectedAppointment(appointmentData); 
    setOpenModal(true); 
  };

  // Close the modal
  const handleCloseModal = () => {
    setOpenModal(false);
    // setSelectedAppointment(null);
  };

   const handleDateClick = (date) => {
    dispatch(setLoader(true))
    setCurrentDate(date);
    setView("day"); // Switch to day view when a date is clicked
    setTimeout(() => {
      dispatch(setLoader(false))
    }, 3000);
  };

  

  // Custom Appointment component to style it and handle click
  const CustomAppointment = ({ children, style, data, ...restProps }) => (
    <Appointments.Appointment
      {...restProps}
      style={{
        ...style,
      
        backgroundColor: data.backgroundColor,
      width: '100%', // Make it responsive by taking full cell width
      // maxWidth: '160px', // Maximum width for larger screens
      borderRadius: '4px',
      cursor: 'pointer',
      color: 'black',
      fontWeight: 'bold',
      }}
      // onClick={() => handleAppointmentClick(data)}
    >
      <div className="w-full pl-4 pt-1">
        <div className={`text-black ${configurationData && configurationData?.calendar_interval >=20 ? 'text-xs': 'text-lg'} flex gap-2 `} >{data.slotDetails.supplier_name}  | {" "} {data.title}</div>
        {/* <div className="text-black text-sm"></div> */}
        {/* <div>{data.startDate}</div>
        <div>{" - "}</div>
        <div>{data.endDate}</div> */}
      </div>
    </Appointments.Appointment>
  );

const dispatch=useDispatch()
  useEffect(()=>{
    dispatch(setLoader(true))
    setInterval(() => {
      dispatch(setLoader(false))
    }, 3000);
  },[currentDate])

  const handleViewChange = (selectedView) => {
    dispatch(setLoader(true));
    setView(selectedView);
    setTimeout(() => {
      dispatch(setLoader(false));
    }, 3000);
  };


  const fetchData = async () => {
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

      const { ok, configData, warehouses, docTypes, errorMessage } = parseConfigurationResponse(response);
      if (!ok) {
        setDocTypesError(errorMessage);
        setDocTypeOptions([]);
        setWarehousesList([]);
        setSelectedDocTypeOption("Select Doc Type");
        return;
      }

      setConfigurationData(configData);
      setWarehousesList(Array.isArray(warehouses) ? warehouses : []);
      setDocTypeOptions(docTypes);
      setSelectedDocTypeOption(docTypes.length > 0 ? docTypes[0]?.name : "Select Doc Type");
    } catch (error) {
      console.error('Error fetching configuration:', error);
      setDocTypesError("Failed to load document types.");
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
      }
    } finally {
      setDocTypesLoading(false);
    }
  };

  const fetchBlockedSlots = async () => {
    setBlocksLoading(true);
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/blocked-slots`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (response?.data) {
        setBlockedSlots(Array.isArray(response.data.blockedSlots) ? response.data.blockedSlots : []);
        if (Array.isArray(response.data.fixedBreaks) && response.data.fixedBreaks.length > 0) {
          setFixedBreaks(response.data.fixedBreaks);
        }
      }
    } catch (error) {
      console.error("Error fetching blocked slots:", error);
      toast.error("Failed to fetch configured blocked periods.");
    } finally {
      setBlocksLoading(false);
    }
  };

  const fetchSuppliersList = async () => {
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/suppliers`,
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { page: 1, limit: 1000 },
        }
      );
      if (Array.isArray(response?.data?.suppliers)) {
        setSuppliersList(response.data.suppliers);
      }
    } catch (error) {
      console.error("Error fetching suppliers for block time:", error);
    }
  };

  const availableDocksForForm = React.useMemo(() => {
    if (!Array.isArray(warehousesList) || warehousesList.length === 0) {
      return docTypeOptions.map((d) => ({ ...d, warehouseName: d.warehouse || "" }));
    }
    const targetWarehouses = blockWarehouse
      ? warehousesList.filter((w) => w.name === blockWarehouse)
      : warehousesList;
    return targetWarehouses.flatMap((w) =>
      (w.documents || []).map((d) => ({
        ...d,
        warehouseName: w.name,
      }))
    );
  }, [warehousesList, blockWarehouse, docTypeOptions]);

  const allConfiguredDocks = React.useMemo(() => {
    if (!Array.isArray(warehousesList) || warehousesList.length === 0) {
      return docTypeOptions;
    }
    return warehousesList.flatMap((w) =>
      (w.documents || []).map((d) => ({ ...d, warehouseName: w.name }))
    );
  }, [warehousesList, docTypeOptions]);

  const filteredBlockedSlots = React.useMemo(() => {
    const searchLower = filterSearch.trim().toLowerCase();
    return blockedSlots.filter((blk) => {
      if (
        searchLower &&
        !(blk.reason || "").toLowerCase().includes(searchLower) &&
        !(blk.description || "").toLowerCase().includes(searchLower)
      ) {
        return false;
      }
      if (filterDate && blk.blockDate !== filterDate) return false;
      if (filterSupplier === "global" && blk.scope !== "global") return false;
      if (filterSupplier && filterSupplier !== "global" && String(blk.supplierId) !== filterSupplier) {
        return false;
      }
      if (filterDock === "all_docks" && blk.doc_type) return false;
      if (filterDock && filterDock !== "all_docks" && blk.doc_type !== filterDock) {
        return false;
      }
      if (filterStatus && (blk.status || "Active") !== filterStatus) return false;
      return true;
    });
  }, [blockedSlots, filterSearch, filterDate, filterSupplier, filterDock, filterStatus]);

  const resetBlockForm = () => {
    setEditingBlockId(null);
    setBlockReasonCategory("Maintenance");
    setBlockCustomReason("");
    setBlockScope("global");
    setBlockSupplierId("");
    setBlockWarehouse("");
    setBlockDockScope("all");
    setBlockDocType("");
    setBlockDate(moment().format("YYYY-MM-DD"));
    setBlockStartTime("10:00 AM");
    setBlockEndTime("12:00 PM");
    setBlockStatus("Active");
    setBlockDescription("");
    setBlockFormError("");
    setConflictWarning(null);
  };

  const submitBlockSlot = async (confirmWithExistingBookings = false) => {
    setBlockFormError("");
    const startMin = parseTimeLabelToMinutes(blockStartTime);
    const rawEndMin = parseTimeLabelToMinutes(blockEndTime);
    const endMin = rawEndMin === 0 && startMin !== null && startMin >= 0 ? 1440 : rawEndMin;

    if (!blockDate) {
      setBlockFormError("Block date is required.");
      return;
    }
    if (startMin === null || endMin === null || startMin >= endMin) {
      setBlockFormError("Start time must be earlier than end time.");
      return;
    }
    if (blockScope === "supplier" && !blockSupplierId) {
      setBlockFormError("Please select a supplier.");
      return;
    }
    if (blockDockScope === "specific" && !blockDocType) {
      setBlockFormError("Please select a specific dock.");
      return;
    }
    if (blockReasonCategory === "Other" && !blockCustomReason.trim()) {
      setBlockFormError("Please enter a custom reason when Other is selected.");
      return;
    }

    const payload = {
      scope: blockScope,
      supplierScope: blockScope === "supplier" ? "specific" : "all",
      supplierId: blockScope === "supplier" ? blockSupplierId : null,
      warehouse: blockWarehouse || null,
      dockScope: blockDockScope,
      doc_type: blockDockScope === "specific" ? blockDocType : null,
      blockDate,
      startTime: blockStartTime,
      endTime: blockEndTime,
      status: blockStatus,
      reasonCategory: blockReasonCategory,
      customReason: blockReasonCategory === "Other" ? blockCustomReason.trim() : "",
      description: blockDescription.trim(),
      confirmWithExistingBookings,
    };

    setSavingBlock(true);
    try {
      if (editingBlockId) {
        await axios.put(
          `${import.meta.env.VITE_API_URL}/api/blocked-slots/${editingBlockId}`,
          payload,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        toast.success("Blocked period updated successfully");
      } else {
        await axios.post(
          `${import.meta.env.VITE_API_URL}/api/blocked-slots`,
          payload,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        toast.success("Blocked period created successfully");
      }
      resetBlockForm();
      fetchBlockedSlots();
    } catch (error) {
      const data = error.response?.data;
      if (error.response?.status === 409 && data?.requiresResolution) {
        setConflictWarning({
          message: data.message,
          conflictingBookings: data.conflictingBookings || [],
        });
        return;
      }
      const msg = data?.message || "Failed to save blocked period.";
      setBlockFormError(msg);
      toast.error(msg);
    } finally {
      setSavingBlock(false);
    }
  };

  const handleEditBlock = (blk) => {
    setEditingBlockId(blk._id);
    setBlockReasonCategory(
      BLOCK_REASONS.includes(blk.reasonCategory) ? blk.reasonCategory : "Other"
    );
    setBlockCustomReason(
      blk.reasonCategory === "Other" || !BLOCK_REASONS.includes(blk.reasonCategory)
        ? blk.reason || ""
        : ""
    );
    setBlockScope(blk.scope || "global");
    setBlockSupplierId(blk.supplierId || "");
    setBlockWarehouse(blk.warehouse || "");
    setBlockDockScope(blk.doc_type ? "specific" : "all");
    setBlockDocType(blk.doc_type || "");
    setBlockDate(blk.blockDate || moment().format("YYYY-MM-DD"));
    setBlockStartTime(blk.startTime || "10:00 AM");
    setBlockEndTime(blk.endTime || "12:00 PM");
    setBlockStatus(blk.status || "Active");
    setBlockDescription(blk.description || "");
    setBlockFormError("");
    setConflictWarning(null);
  };

  const handleToggleBlockStatus = async (blk) => {
    const nextStatus = (blk.status || "Active") === "Active" ? "Inactive" : "Active";
    try {
      await axios.patch(
        `${import.meta.env.VITE_API_URL}/api/blocked-slots/${blk._id}/status`,
        { status: nextStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(`Block ${nextStatus === "Active" ? "activated" : "deactivated"}`);
      fetchBlockedSlots();
    } catch (error) {
      const data = error.response?.data;
      if (error.response?.status === 409 && data?.requiresResolution) {
        if (
          window.confirm(
            `${data.message}\n\nActivate anyway while keeping existing bookings intact?`
          )
        ) {
          await axios.patch(
            `${import.meta.env.VITE_API_URL}/api/blocked-slots/${blk._id}/status`,
            { status: nextStatus, confirmWithExistingBookings: true },
            { headers: { Authorization: `Bearer ${token}` } }
          );
          toast.success("Block activated (existing bookings preserved)");
          fetchBlockedSlots();
        }
        return;
      }
      toast.error(data?.message || "Failed to update block status");
    }
  };

  const confirmDeleteBlock = async () => {
    if (!deleteTargetBlock?._id) return;
    try {
      await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/blocked-slots/${deleteTargetBlock._id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Blocked period deleted successfully");
      if (editingBlockId === deleteTargetBlock._id) {
        resetBlockForm();
      }
      setDeleteTargetBlock(null);
      fetchBlockedSlots();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete blocked period");
    }
  };

  useEffect(() => {
    
    fetchData();
    fetchBlockedSlots();
    fetchSuppliersList();
  }, [token,]); // Only run once on component mount


  return (
    <Paper style={{ height: '100%', overflowY: 'auto' }}>
           


<div className='absolute right-10 top-[98px]  z-50' >

<div className="relative">
  <button
    className="p-2 h-11 font-medium text-lg rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between text-black w-48 hover:cursor-pointer"
    onClick={() => setIsDropdownOpen((prev) => !prev)}
   
  >
    {selectedDocTypeOption || "Select Doc Type"}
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
</div>

      
      <Scheduler data={slotData}>
        <ViewState currentDate={currentDate} onCurrentDateChange={handleCurrentDateChange} />
       
         {view === 'month' ? (
          <MonthView
            timeTableCellComponent={(props) => (
              <MonthView.TimeTableCell
                {...props}
                style={{
                  width: '100px',
                  height: '200px',
                  fontSize: '1em',
                }}
                onClick={() => handleDateClick(props.startDate)} // Switch to Day view when a date is clicked
              />
            )}
          />
        ) : view==="week" ?
        (
       
      <WeekView
      startDayHour={7}
      endDayHour={21}
      cellDuration={configurationData?.calendar_interval || 30}
      timeTableCellComponent={(props) => (
        <WeekView.TimeTableCell
          {...props}
          style={{
            width: '100%', // Adjust width as needed for consistency with Appointments
            fontSize: '1em',
          }}
        />
      )}
    />
        ) 
        : (
          <DayView
          startDayHour={startDayHour}
          endDayHour={endDayHour}
          cellDuration={configurationData?.calendar_interval || 30}
         
          timeTableCellComponent={(props) => (
            <DayView.TimeTableCell
              {...props}
              style={{
                width: '100%', // Adjust width as needed for consistency with Appointments
                fontSize: '1em',
              }}
            />
          )}
        />
        
        )}

        <Toolbar />
        <DateNavigator />
        <Appointments appointmentComponent={CustomAppointment} />
      </Scheduler>

      {/* Back Button */}
   

        {/* <Toolbar />
        <DateNavigator />
        <Appointments appointmentComponent={CustomAppointment} />
      </Scheduler> */}

      <Dialog
        open={openModal}
        onClose={handleCloseModal}
        PaperProps={{
          style: {
            backgroundColor:
              selectedAppointment?.slotDetails?.status?.toLowerCase() === "shipment in transit" ? 'lightgrey' :
              selectedAppointment?.slotDetails?.status?.toLowerCase() === "gate entry in progress" ? 'yellow' :
              selectedAppointment?.slotDetails?.status?.toLowerCase() === "grn completed" ? 'lightgreen' :
              selectedAppointment?.slotDetails?.status?.toLowerCase() === "no show"  ? 'red' :'red',
          }
        }}
      >
        <DialogTitle>Slot Booking Details</DialogTitle>
        <DialogContent>
          {selectedAppointment ? (
            <>
            <p>
 <strong>Supplier Name:</strong>
            <span>{selectedAppointment.slotDetails.supplier_name}</span>

            </p>
           
              <p><strong>Start Time:</strong> {selectedAppointment.slotDetails.startTime}</p>
              <p><strong>End Time:</strong> {selectedAppointment.slotDetails.endTime}</p>
              {selectedAppointment.slotDetails.binOrPallet?.bin && (
                <p><strong>Bin:</strong> {selectedAppointment.slotDetails.binOrPallet.bin}</p>
              )}
              {selectedAppointment.slotDetails.binOrPallet?.pallet && (
                <p><strong>Pallet:</strong> {selectedAppointment.slotDetails.binOrPallet.pallet}</p>
              )}
            </>
          ) : (
            <p>No appointment details available.</p>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseModal} color="primary">Close</Button>
        </DialogActions>
      </Dialog>

      {/* Admin Block Time Management Section (Two-Panel Layout) */}
      <div className="p-6 border-t border-gray-200 bg-gray-50 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-800">
              Booking Schedule &amp; Block Management — Block Time
            </h2>
            <p className="text-sm text-gray-600">
              Configure operational breaks and block slots for maintenance, equipment failure, or operational issues.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {fixedBreaks.map((brk, idx) => (
              <span
                key={`${brk.startTime}-${idx}`}
                className={`px-3 py-1 rounded-full bg-primary-50 border border-primary-200 text-primary-800 text-xs font-medium`}
              >
                {brk.startTime} – {brk.endTime}: {brk.reason}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Create / Edit Blocked Period Form */}
          <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl shadow-sm p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-800 text-lg">
                {editingBlockId ? "Edit Blocked Period" : "Create Blocked Period"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setBlockStartTime("12:00 AM");
                  setBlockEndTime("12:00 AM");
                }}
                className="text-xs px-2.5 py-1 rounded border border-primary-300 text-primary-700 hover:bg-primary-50 font-medium"
              >
                Entire Day
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {/* Block Reason */}
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">
                  Block Reason <span className="text-red-500">*</span>
                </label>
                <select
                  className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                  value={blockReasonCategory}
                  onChange={(e) => setBlockReasonCategory(e.target.value)}
                >
                  {BLOCK_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {blockReasonCategory === "Other" && (
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    Custom Reason <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Enter custom block reason"
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockCustomReason}
                    onChange={(e) => setBlockCustomReason(e.target.value)}
                  />
                </div>
              )}

              {/* Supplier Scope */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">Supplier Scope</label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockScope}
                    onChange={(e) => {
                      setBlockScope(e.target.value);
                      if (e.target.value === "global") setBlockSupplierId("");
                    }}
                  >
                    <option value="global">All Suppliers</option>
                    <option value="supplier">Specific Supplier</option>
                  </select>
                </div>

                {/* Block Date */}
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    Block Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockDate}
                    onChange={(e) => setBlockDate(e.target.value)}
                  />
                </div>
              </div>

              {blockScope === "supplier" && (
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    Select Supplier <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockSupplierId}
                    onChange={(e) => setBlockSupplierId(e.target.value)}
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliersList.map((sup) => (
                      <option key={sup._id} value={sup._id}>
                        {sup.name} ({sup.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Warehouse & Dock Scope */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">Warehouse</label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockWarehouse}
                    onChange={(e) => {
                      setBlockWarehouse(e.target.value);
                      setBlockDocType("");
                    }}
                  >
                    <option value="">All Warehouses</option>
                    {warehousesList.map((wh) => (
                      <option key={wh.name} value={wh.name}>
                        {wh.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">Dock Scope</label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockDockScope}
                    onChange={(e) => {
                      setBlockDockScope(e.target.value);
                      if (e.target.value === "all") setBlockDocType("");
                    }}
                  >
                    <option value="all">All Docks</option>
                    <option value="specific">Specific Dock</option>
                  </select>
                </div>
              </div>

              {blockDockScope === "specific" && (
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    Select Dock <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockDocType}
                    onChange={(e) => setBlockDocType(e.target.value)}
                  >
                    <option value="">-- Select Dock --</option>
                    {availableDocksForForm.map((doc) => (
                      <option key={`${doc.warehouseName}-${doc.name}`} value={doc.name}>
                        {doc.warehouseName ? `${doc.warehouseName} — ${doc.name}` : doc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Start Time, End Time & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    Start Time <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockStartTime}
                    onChange={(e) => setBlockStartTime(e.target.value)}
                  >
                    {startTimeOptions.map((opt) => (
                      <option key={`start-${opt}`} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">
                    End Time <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockEndTime}
                    onChange={(e) => setBlockEndTime(e.target.value)}
                  >
                    {endTimeOptions.map((opt) => (
                      <option key={`end-${opt}`} value={opt}>
                        {opt === "12:00 AM" ? "12:00 AM (End of Day)" : opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">Block Status</label>
                  <select
                    className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm"
                    value={blockStatus}
                    onChange={(e) => setBlockStatus(e.target.value)}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Description / Remarks */}
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">
                  Description / Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional details (e.g., Dock equipment under maintenance)"
                  className="p-2 border border-gray-300 rounded-lg bg-white text-gray-800 text-sm resize-none"
                  value={blockDescription}
                  onChange={(e) => setBlockDescription(e.target.value)}
                />
              </div>
            </div>

            {blockFormError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {blockFormError}
              </div>
            )}

            {conflictWarning && (
              <div className="p-4 bg-yellow-50 border border-yellow-300 rounded-lg flex flex-col gap-2">
                <p className="text-sm font-semibold text-yellow-900">
                  Warning: {conflictWarning.message}
                </p>
                <ul className="text-xs text-yellow-800 list-disc pl-5">
                  {conflictWarning.conflictingBookings.map((b) => (
                    <li key={b.slotId}>
                      {b.supplierName || b.email} — {b.startTime} to {b.endTime} ({b.warehouse || ""} {b.doc_type || ""})
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 mt-1">
                  <button
                    type="button"
                    disabled={savingBlock}
                    onClick={() => submitBlockSlot(true)}
                    className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-md text-xs font-medium disabled:opacity-50"
                  >
                    Block Future Bookings (Keep Existing Bookings)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConflictWarning(null)}
                    className="px-3 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-md text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="flex gap-3 justify-end pt-2">
              {editingBlockId && (
                <button
                  type="button"
                  onClick={resetBlockForm}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg text-sm font-medium"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                disabled={savingBlock}
                onClick={() => submitBlockSlot(false)}
                className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold shadow-sm disabled:opacity-50"
              >
                {savingBlock
                  ? "Saving..."
                  : editingBlockId
                  ? "Update Block"
                  : "Create Block"}
              </button>
            </div>
          </div>

          {/* Right Panel: Configured Blocked Periods Table & Filters */}
          <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl shadow-sm p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-gray-100 pb-3">
              <h3 className="font-bold text-gray-800 text-lg">
                Configured Blocked Periods ({filteredBlockedSlots.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFilterSearch("");
                  setFilterDate("");
                  setFilterSupplier("");
                  setFilterDock("");
                  setFilterStatus("");
                }}
                className="text-xs text-primary-700 hover:underline font-medium self-start sm:self-auto"
              >
                Reset Filters
              </button>
            </div>

            {/* Search & Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2">
              <input
                type="text"
                placeholder="Search reason..."
                className="p-2 border border-gray-300 rounded-lg text-xs bg-white text-gray-800"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
              />
              <input
                type="date"
                className="p-2 border border-gray-300 rounded-lg text-xs bg-white text-gray-800"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
              />
              <select
                className="p-2 border border-gray-300 rounded-lg text-xs bg-white text-gray-800"
                value={filterSupplier}
                onChange={(e) => setFilterSupplier(e.target.value)}
              >
                <option value="">All Suppliers Filter</option>
                <option value="global">All Suppliers (Global)</option>
                {suppliersList.map((sup) => (
                  <option key={sup._id} value={sup._id}>
                    {sup.name}
                  </option>
                ))}
              </select>
              <select
                className="p-2 border border-gray-300 rounded-lg text-xs bg-white text-gray-800"
                value={filterDock}
                onChange={(e) => setFilterDock(e.target.value)}
              >
                <option value="">All Docks Filter</option>
                <option value="all_docks">All Docks Scope</option>
                {allConfiguredDocks.map((doc) => (
                  <option key={`${doc.warehouseName || ""}-${doc.name}`} value={doc.name}>
                    {doc.warehouseName ? `${doc.warehouseName} — ${doc.name}` : doc.name}
                  </option>
                ))}
              </select>
              <select
                className="p-2 border border-gray-300 rounded-lg text-xs bg-white text-gray-800"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            {blocksLoading ? (
              <div className="py-10 text-center text-sm text-gray-500">
                Loading configured blocked periods...
              </div>
            ) : filteredBlockedSlots.length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-lg">
                No blocked periods found matching the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                      <th className="py-2.5 px-2">Block Reason</th>
                      <th className="py-2.5 px-2">Date</th>
                      <th className="py-2.5 px-2">Start Time</th>
                      <th className="py-2.5 px-2">End Time</th>
                      <th className="py-2.5 px-2">Supplier Scope</th>
                      <th className="py-2.5 px-2">Dock Scope</th>
                      <th className="py-2.5 px-2">Status</th>
                      <th className="py-2.5 px-2">Description</th>
                      <th className="py-2.5 px-2">Created By</th>
                      <th className="py-2.5 px-2">Created At</th>
                      <th className="py-2.5 px-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBlockedSlots.map((blk) => {
                      const isActive = (blk.status || "Active") === "Active";
                      const dockScopeLabel = `${blk.warehouse || "All Warehouses"} / ${
                        blk.doc_type || "All Docks"
                      }`;
                      return (
                        <tr key={blk._id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-2.5 px-2 font-semibold text-red-700">{blk.reason}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">{blk.blockDate}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">{blk.startTime}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            {blk.endTime === "12:00 AM" ? "12:00 AM (EOD)" : blk.endTime}
                          </td>
                          <td className="py-2.5 px-2 font-medium text-gray-800">
                            {blk.scope === "global"
                              ? "All Suppliers"
                              : blk.supplierName || blk.supplierEmail}
                          </td>
                          <td className="py-2.5 px-2 text-gray-700">{dockScopeLabel}</td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${
                                isActive
                                  ? "bg-green-100 text-green-700"
                                  : "bg-gray-200 text-gray-600"
                              }`}
                            >
                              {isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-gray-600 max-w-[160px] truncate" title={blk.description || ""}>
                            {blk.description || "-"}
                          </td>
                          <td className="py-2.5 px-2 text-gray-600">{blk.createdBy || "-"}</td>
                          <td className="py-2.5 px-2 text-gray-600 whitespace-nowrap">
                            {blk.createdAt ? moment(blk.createdAt).format("DD-MM-YYYY HH:mm") : "-"}
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleEditBlock(blk)}
                                className="px-2 py-1 bg-primary-600 hover:bg-primary-700 text-white rounded text-[11px]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleBlockStatus(blk)}
                                className={`px-2 py-1 rounded text-[11px] text-white ${
                                  isActive
                                    ? "bg-amber-600 hover:bg-amber-700"
                                    : "bg-green-600 hover:bg-green-700"
                                }`}
                              >
                                {isActive ? "Deactivate" : "Activate"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTargetBlock(blk)}
                                className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px]"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTargetBlock)} onClose={() => setDeleteTargetBlock(null)}>
        <DialogTitle>Confirm Delete Blocked Period</DialogTitle>
        <DialogContent>
          <p className="text-sm text-gray-700">
            Are you sure you want to delete the blocked period{" "}
            <strong>{deleteTargetBlock?.reason}</strong> on{" "}
            <strong>{deleteTargetBlock?.blockDate}</strong> ({deleteTargetBlock?.startTime} –{" "}
            {deleteTargetBlock?.endTime})?
          </p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTargetBlock(null)} color="inherit">
            Cancel
          </Button>
          <Button onClick={confirmDeleteBlock} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};


export default CalendarSchedule;