import React, { useState, useEffect, useRef } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
} from "@tanstack/react-table";
import { FaSortDown, FaSortUp, FaSearch, FaSort, FaFilePdf, FaDownload, FaCalendarAlt, FaTimesCircle } from "react-icons/fa";
import axios from "axios";
import moment from "moment";
import Container from "../../components/container";
import { useDispatch, useSelector } from "react-redux";
import { setLoader } from "../../utils/redux/loaderSlice";
import Calendar from "../../components/calendar";
import { ArrowDropDown } from "@mui/icons-material";
import toast from "react-hot-toast";
import { setSelectedDate } from "../../utils/redux/store";
import { openOrDownloadDCReportPdf, parseConfigurationResponse } from "../../utils/utils";


const BookedAppointments = () => {

    const today = useSelector((state) => state.calendar.today);
      useEffect(() => {
       
          dispatch(setSelectedDate(today));
        
      }, []);

  const selectDate = useSelector((state) => state.calendar.selectedDate);
  const [allData, setAllData] = useState();
  const [data, setData] = useState([]);
  const [sorting, setSorting] = useState([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [pageIndex, setPageIndex] = useState(0); // State to handle pageIndex
  const [isCalendarOpen, setIsCalendarOpen] = useState(false); // State to control calendar visibility
  const calendarRef = useRef(null); // Ref for the calendar div
  const inputRef = useRef(null); // Ref for the input field
  const dispatch = useDispatch();
  const selectedDateForTable = selectDate && selectDate.format("DD-MM-YYYY") ;
  const token = localStorage.getItem("accessToken"); // Authorization token from localStorage
  const [docTypeOptions,setDocTypeOptions]=useState([])
  const [docTypesLoading, setDocTypesLoading] = useState(true);
  const [docTypesError, setDocTypesError] = useState("");
  const [sortBy, setSortBy] = useState("startTime"); // Default sorting column
  const [sortOrder, setSortOrder] = useState("asc"); // Default order
//   const [selectedDocTypeOption,setSelectedDocTypeOption]=useState("Select Doc Type")
//   const handleChangeDoctypeOption=(selectedDocType)=>{
// setSelectedDocTypeOption(selectedDocType)
//   }

const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
const [selectedDocTypeOption, setSelectedDocTypeOption] = React.useState("");
const [cancelTargetSlot, setCancelTargetSlot] = useState(null);
const [cancellingSlot, setCancellingSlot] = useState(false);

const [rescheduleTargetSlot, setRescheduleTargetSlot] = useState(null);
const [rescheduleDate, setRescheduleDate] = useState(moment().format("YYYY-MM-DD"));
const [rescheduleSlots, setRescheduleSlots] = useState([]);
const [rescheduleSelectedTime, setRescheduleSelectedTime] = useState("");
const [rescheduleLoading, setRescheduleLoading] = useState(false);
const [rescheduleError, setRescheduleError] = useState("");
const [reschedulingSlot, setReschedulingSlot] = useState(false);
const handleChangeDoctypeOption = (value) => {
  setSelectedDocTypeOption(value);
  setIsDropdownOpen(false); // Close dropdown after selection
};

  // Fetch all booked slots when the component mounts
  const fetchData = async () => {
    dispatch(setLoader(true));
    try {
      const token = localStorage.getItem("accessToken");
      const date = selectDate ? selectDate.format("YYYY-MM-DD") : "";
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/supplier/sort/bookedslots`,
        {
          sortBy:sortBy,
          sortOrder:sortOrder,
          date: date,
          page: pageIndex + 1,
          limit: pageSize,
          doc_type: selectedDocTypeOption.toLowerCase() === "select doc type" ? null : selectedDocTypeOption,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`, // Include the token in the headers
          },
        
        }
      );

      // Assuming response.data is an object and the booked slots are under a property named 'appointments'
      setData(response.data.bookedSlots || []); // Set the fetched booked slots data
      setAllData(response.data);   
      // if(response){
     
      // }
      
    } catch (error) {
      dispatch(setLoader(false));
      console.error("Error fetching appointments", error);
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
      }
    }
  };
  useEffect(() => {
 
  if(selectedDocTypeOption.toLocaleLowerCase()!=="select doc type" && selectedDocTypeOption!==""){
        fetchData();
  }

   
    
  }, [pageIndex, pageSize, dispatch,selectDate,selectedDocTypeOption]);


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

      const { ok, docTypes, errorMessage } = parseConfigurationResponse(response);
      if (!ok) {
        setDocTypesError(errorMessage);
        setDocTypeOptions([]);
        setSelectedDocTypeOption("Select Doc Type");
        return;
      }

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
  
  useEffect(() => {
    
    fetchConfigurationData();
  }, [token]); // Only run once on component mount
  

  function parseTime(timeStr) {
    // Convert time like "8:00AM" to a Date object
    const [time, meridian] = timeStr.split(/(?=[AP]M)/);
    const [hours, minutes] = time.split(":").map(Number);
  
    let date = new Date();
    date.setHours(meridian === "PM" ? hours + 12 : hours);
    date.setMinutes(minutes || 0);
  
    return date.getTime(); // Return timestamp for easier comparison
  }
  
  // Filtered data based on global filter
  const filteredData = globalFilter
    ? data.filter((row) =>
        row.supplierName.toLowerCase().includes(globalFilter.toLowerCase())
    || row.startTime.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
    || row.endTime.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
    || row.status.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
    ||  row.bin.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
    || row.pallet.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
     || globalFilter.toString()==="bins" || globalFilter.toString()==="pallets"
  )
    : data;

  const handleConfirmCancelAppointment = async () => {
    if (!cancelTargetSlot?.slotId) return;
    setCancellingSlot(true);
    try {
      const activeToken = localStorage.getItem("accessToken");
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/book-slot/${cancelTargetSlot.slotId}/cancel`,
        {},
        { headers: { Authorization: `Bearer ${activeToken}` } }
      );
      toast.success(res.data?.message || "Appointment cancelled successfully.");
      setCancelTargetSlot(null);
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to cancel appointment.");
    } finally {
      setCancellingSlot(false);
    }
  };

  const fetchRescheduleAvailableSlots = async (slotRow, targetDate) => {
    if (!slotRow || !targetDate) return;
    setRescheduleLoading(true);
    setRescheduleError("");
    setRescheduleSelectedTime("");
    try {
      const activeToken = localStorage.getItem("accessToken");
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/available-slots`, {
        headers: { Authorization: `Bearer ${activeToken}` },
        params: {
          date: targetDate,
          warehouse: slotRow.warehouse || undefined,
          doc_type: slotRow.doc_type,
        },
      });
      const availableList = Array.isArray(res.data?.slots)
        ? res.data.slots.filter((s) => s.status === "available" && s.available)
        : [];
      setRescheduleSlots(availableList);
    } catch (err) {
      setRescheduleSlots([]);
      setRescheduleError(err.response?.data?.message || "Failed to fetch available slots.");
    } finally {
      setRescheduleLoading(false);
    }
  };

  const openRescheduleModal = (rowData) => {
    const initialDate = rowData.startDate
      ? moment(rowData.startDate).format("YYYY-MM-DD")
      : moment().format("YYYY-MM-DD");
    setRescheduleTargetSlot(rowData);
    setRescheduleDate(initialDate);
    fetchRescheduleAvailableSlots(rowData, initialDate);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTargetSlot?.slotId || !rescheduleDate || !rescheduleSelectedTime) {
      toast.error("Please select a date and available time slot.");
      return;
    }
    setReschedulingSlot(true);
    try {
      const activeToken = localStorage.getItem("accessToken");
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/book-slot/${rescheduleTargetSlot.slotId}/reschedule`,
        {
          startDate: rescheduleDate,
          startTime: rescheduleSelectedTime,
          warehouse: rescheduleTargetSlot.warehouse || undefined,
          doc_type: rescheduleTargetSlot.doc_type,
        },
        { headers: { Authorization: `Bearer ${activeToken}` } }
      );
      toast.success(res.data?.message || "Appointment rescheduled successfully.");
      setRescheduleTargetSlot(null);
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reschedule appointment.");
      await fetchRescheduleAvailableSlots(rescheduleTargetSlot, rescheduleDate);
    } finally {
      setReschedulingSlot(false);
    }
  };

  const columns = [
    {
      accessorKey: "warehouse",
      header: "Plant",
      enableSorting: false,
      cell: (info) => info.getValue() || "-",
    },
    {
      accessorKey: "doc_type",
      header: "Dock Type",
      enableSorting: false,
    },
    {
      accessorKey: "startDate",
      header: "Start Date",
      sortingFn: "datetime",
      cell: (info) => {
        const rawDate = info.getValue();
        const formattedDate = new Date(rawDate).toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
        return formattedDate;
      },
    },
    {
      accessorKey: "startTime",
      header: "Start Time",
      sortingFn: "basic",
      cell: (info) => {
        return info.getValue(); // Display raw time string
      },
    },
    {
      accessorKey: "endTime",
      header: "End Time",
      sortingFn: "basic",
    },
    {
      accessorKey: "bin",
      header: "No. of Items",
      sortingFn: "basic",
      enableSorting: false,
      cell: (info) => {
        const bin = info.row.original.bin;
        const pallet = info.row.original.pallet;
        if (bin) {
          return `${bin} bin${bin > 1 ? 's' : ''}`;
        } else if (pallet) {
          return `${pallet} pallet${pallet > 1 ? 's' : ''}`;
        }
        return "0 items";
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      sortingFn: "basic",
      enableSorting: false,
      cell: (info) => {
        const status = info.getValue();
        return status === "No Show" ? "Vehicle not reported" : status;
      },
    },
    {
      id: "dcReport",
      header: "DC Report",
      enableSorting: false,
      cell: ({ row }) => {
        const rowData = row.original;
        if (rowData.status !== "GRN Completed") {
          return <span className="text-xs text-gray-400">-</span>;
        }
        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await openOrDownloadDCReportPdf(
                    rowData.slotId,
                    import.meta.env.VITE_API_URL,
                    localStorage.getItem("accessToken"),
                    { download: false }
                  );
                } catch (err) {
                  toast.error(err.message || "Failed to open DC Report");
                }
              }}
              className="px-2 py-1 rounded text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 flex items-center gap-1"
            >
              <FaFilePdf size={12} /> View
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await openOrDownloadDCReportPdf(
                    rowData.slotId,
                    import.meta.env.VITE_API_URL,
                    localStorage.getItem("accessToken"),
                    {
                      download: true,
                      fileName: rowData.dcReport?.pdfFileName || `DC_Report_${rowData.slotId}.pdf`,
                    }
                  );
                } catch (err) {
                  toast.error(err.message || "Failed to download DC Report");
                }
              }}
              className="px-2 py-1 rounded text-xs font-semibold bg-primary-600 text-white hover:bg-primary-700 flex items-center gap-1"
            >
              <FaDownload size={11} /> PDF
            </button>
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => {
        const rowData = row.original;
        const locked =
          rowData.status === "Cancelled" || rowData.status === "GRN Completed";
        if (locked) {
          return <span className="text-xs text-gray-400">-</span>;
        }
        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openRescheduleModal(rowData)}
              className="px-2 py-1 rounded text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 flex items-center gap-1"
            >
              <FaCalendarAlt size={11} /> Reschedule
            </button>
            <button
              type="button"
              onClick={() => setCancelTargetSlot(rowData)}
              className="px-2 py-1 rounded text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 flex items-center gap-1"
            >
              <FaTimesCircle size={11} /> Cancel
            </button>
          </div>
        );
      },
    },
  ];

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      globalFilter,
      pagination: { pageSize, pageIndex }, // Set pagination state
    },
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      const newState = updater({
        pageIndex,
        pageSize,
      });
      setPageIndex(newState.pageIndex);
      setPageSize(newState.pageSize);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    pageCount: allData?.totalPages, // Total page count
    enableSorting: true,
  });

  const handlePageChange = (page) => {
    setPageIndex(page - 1); // Update pageIndex based on selected page
  };

  // Close calendar if clicked outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        calendarRef.current && !calendarRef.current.contains(event.target) && 
        inputRef.current && !inputRef.current.contains(event.target)
      ) {
        setIsCalendarOpen(false);
      }
    };
    
    // Add event listener for clicks outside
    document.addEventListener("mousedown", handleClickOutside);

    // Cleanup the event listener when component unmounts
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <Container>
      <div className="p-4 h-[85vh] overflow-y-auto scroll-right-bar">
      <div className="mb-3 flex w-full items-center space-x-4">
  <h1 className="font-bold text-2xl">
    BOOKED APPOINTMENTS
  </h1>
  {/* <select
  className="p-2 font-medium text-lg rounded-md bg-white border-2 border-orange-600 outline-none text-black w-48 hover:cursor-pointer"
  value={selectedDocTypeOption}
  onChange={(e) => handleChangeDoctypeOption(e.target.value)}
>
  <option value="Select Doc Type"  disabled className="hover:bg-orange-500">
    Select Doc Type
  </option>
  {docTypeOptions.length > 0 &&
    docTypeOptions.map((doc) => (
      <option
        disabled={!doc.isEnable}
        key={doc.name}
        value={doc.name}
        className={`${
          doc.isEnable ? "hover:bg-orange-500" : "text-gray-400"
        }`}
      >
        {doc.name}
      </option>
    ))}
</select> */}
<div className="relative">
  <button
    className="p-2 font-medium text-lg rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between text-black w-48 hover:cursor-pointer"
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

  <div className="flex-grow relative">
    <input
      ref={inputRef}
      type="text"
      placeholder={selectedDateForTable}
      onFocus={() => setIsCalendarOpen(true)}
      readOnly
      className="p-2 border-2 cursor-pointer border-orange-600 rounded-md bg-transparent placeholder:text-black placeholder:font-extrabold text-orange-600 placeholder:text-center"
    />
    {isCalendarOpen && (
      <div ref={calendarRef} className="absolute top-12 z-10">
        <Calendar />
      </div>
    )}
  </div>
  <div className="flex items-center">
    <FaSearch className="m-2" />
    <input
      type="text"
      placeholder="Search Supplier Name..."
      value={globalFilter}
      onChange={(e) => setGlobalFilter(e.target.value)}
      className="p-1 outline-none border-b-2 border-0 border-gray-400 bg-transparent"
    />
  </div>
</div>
        <table className="min-w-full divide-y divide-gray-200">
             <thead className="bg-gray-50">
             {table.getHeaderGroups().map((headerGroup) => (
               <tr key={headerGroup.id}>
                 {headerGroup.headers.map((header) => {
                   const isSorted = sortBy === header.column.id;
                   const newSortOrder = isSorted && sortOrder === "asc" ? "desc" : "asc";
         
                   return (
                     <th
                       key={header.id}
                       className="px-6 py-3 text-left text-sm font-semibold text-gray-600 uppercase tracking-wider"
                     >
                       <div className="flex items-center">
                         {/* Display column header text */}
                         {flexRender(header.column.columnDef.header, header.getContext())}
         
                         {/* Show sorting icon only if sorting is enabled */}
                         {header.column.columnDef.enableSorting !== false && (
                           <span
                             className="ml-2 cursor-pointer"
                             onClick={(e) => {
                               e.stopPropagation(); // Prevent sorting when clicking the header text
                               setSortBy(header.column.id);
                               setSortOrder(newSortOrder);
                               fetchData();
                             }}
                           >
                             {isSorted ? (
                               sortOrder === "asc" ? <FaSortUp /> : <FaSortDown />
                             ) : (
                               <FaSort className="text-gray-400" />
                             )}
                           </span>
                         )}
                       </div>
                     </th>
                   );
                 })}
               </tr>
             ))}
           </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900"
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-between items-center mt-4">
          <div>
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className={`px-4 py-2 ml-2 border rounded ${
                !table.getCanPreviousPage()
                  ? "border-gray-300 cursor-not-allowed"
                  : "border-blue-500 text-blue-500"
              }`}
            >
              Prev
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className={`px-4 py-2 ml-2 border rounded ${
                !table.getCanNextPage()
                  ? "border-gray-300 cursor-not-allowed"
                  : "border-blue-500 text-blue-500"
              }`}
            >
              Next
            </button>
          </div>
          <span>
            Page{" "}
            <strong>
              {pageIndex + 1} of {allData?.totalPages}
            </strong>{" "}
          </span>
        </div>
      </div>

      {/* Cancel Appointment Confirmation Modal */}
      {cancelTargetSlot && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white w-96 p-6 rounded-lg shadow-lg">
            <h2 className="text-xl font-semibold text-gray-800 mb-3">
              Cancel Appointment
            </h2>
            <p className="text-sm text-gray-600 mb-5">
              Cancel booking on{" "}
              <strong>{moment(cancelTargetSlot.startDate).format("DD MMM YYYY")}</strong> (
              {cancelTargetSlot.startTime} – {cancelTargetSlot.endTime}) for{" "}
              <strong>
                {cancelTargetSlot.warehouse ? `${cancelTargetSlot.warehouse} · ` : ""}
                {cancelTargetSlot.doc_type}
              </strong>
              ? This will release the slot for other suppliers.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={cancellingSlot}
                onClick={() => setCancelTargetSlot(null)}
                className="px-4 py-2 text-sm bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancellingSlot}
                onClick={handleConfirmCancelAppointment}
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                {cancellingSlot ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Appointment Modal */}
      {rescheduleTargetSlot && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white w-full max-w-md p-6 rounded-lg shadow-lg">
            <h2 className="text-xl font-semibold text-gray-800 mb-1">
              Reschedule Appointment
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              {rescheduleTargetSlot.warehouse ? `${rescheduleTargetSlot.warehouse} · ` : ""}
              {rescheduleTargetSlot.doc_type} · Current:{" "}
              {moment(rescheduleTargetSlot.startDate).format("DD MMM YYYY")} (
              {rescheduleTargetSlot.startTime})
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                New Appointment Date
              </label>
              <input
                type="date"
                min={moment().format("YYYY-MM-DD")}
                max={moment().add(3, "days").format("YYYY-MM-DD")}
                value={rescheduleDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setRescheduleDate(nextDate);
                  fetchRescheduleAvailableSlots(rescheduleTargetSlot, nextDate);
                }}
                className="w-full p-2 border border-gray-300 rounded-md text-sm"
              />
            </div>

            <div className="mb-5">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Available Time Slots
              </label>
              {rescheduleLoading ? (
                <p className="text-sm text-gray-500 py-3">Loading available slots...</p>
              ) : rescheduleError ? (
                <p className="text-sm text-red-600 py-2">{rescheduleError}</p>
              ) : rescheduleSlots.length === 0 ? (
                <p className="text-sm text-gray-600 py-3 bg-gray-50 border border-gray-200 rounded text-center">
                  No Available Slots for the Selected Date.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto flex flex-col gap-1.5 border border-gray-200 rounded-md p-2">
                  {rescheduleSlots.map((slotItem) => (
                    <button
                      key={slotItem.time}
                      type="button"
                      onClick={() => setRescheduleSelectedTime(slotItem.time)}
                      className={`p-2 rounded text-sm flex justify-between items-center border ${
                        rescheduleSelectedTime === slotItem.time
                          ? "bg-primary-600 text-white border-primary-600"
                          : "bg-gray-50 text-gray-800 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      <span>{slotItem.label || slotItem.time}</span>
                      <span className="text-xs font-medium">Available</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={reschedulingSlot}
                onClick={() => setRescheduleTargetSlot(null)}
                className="px-4 py-2 text-sm bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
              >
                Close
              </button>
              <button
                type="button"
                disabled={reschedulingSlot || !rescheduleSelectedTime}
                onClick={handleConfirmReschedule}
                className="px-4 py-2 text-sm bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-50"
              >
                {reschedulingSlot ? "Rescheduling..." : "Confirm Reschedule"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Container>
  );
};

export default BookedAppointments;
