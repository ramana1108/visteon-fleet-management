import React, { useState, useEffect, useRef } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
} from "@tanstack/react-table";
import {
  FaSortDown,
  FaSortUp,
  FaSearch,
  FaTrash,
  FaSort,
} from "react-icons/fa";
import axios from "axios";
import Container from "../../components/container";
import { useDispatch, useSelector } from "react-redux";
import { setLoader } from "../../utils/redux/loaderSlice";
import Calendar from "../../components/calendar";
import { ArrowDropDown } from "@mui/icons-material";
import toast from "react-hot-toast";
import { setSelectedDate } from "../../utils/redux/store";
import { parseConfigurationResponse } from "../../utils/utils";

const AdminBookedAppointments = () => {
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
  const dispatch = useDispatch();
  const [isCalendarOpen, setIsCalendarOpen] = useState(false); // State to control calendar visibility
  const calendarRef = useRef(null); // Ref for the calendar div
  const inputRef = useRef(null);
  const selectedDateForTable = selectDate && selectDate.format("DD-MM-YYYY");
  const token = localStorage.getItem("accessToken"); // Authorization token from localStorage
  const [docTypeOptions, setDocTypeOptions] = useState([]);
  const [docTypesLoading, setDocTypesLoading] = useState(true);
  const [docTypesError, setDocTypesError] = useState("");
  //   const [selectedDocTypeOption,setSelectedDocTypeOption]=useState("Select Doc Type")
  //   const handleChangeDoctypeOption=(selectedDocType)=>{
  // setSelectedDocTypeOption(selectedDocType)
  //   }

  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
  const [selectedDocTypeOption, setSelectedDocTypeOption] = React.useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [SlotInfo, setSlotInfo] = useState({});
  const [sortBy, setSortBy] = useState("startTime"); // Default sorting column
  const [sortOrder, setSortOrder] = useState("asc"); // Default order

  const handleChangeDoctypeOption = (value) => {
    setSelectedDocTypeOption(value);
    setIsDropdownOpen(false); // Close dropdown after selection
  };

  useEffect(() => {
    setPageIndex(0);
  }, [selectedDocTypeOption]);

  // Fetch all booked slots when the component mounts
  const fetchData = async () => {
    dispatch(setLoader(true));
    try {
      const token = localStorage.getItem("accessToken");
      const date = selectDate ? selectDate.format("YYYY-MM-DD") : "";
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/admin/sort/bookedslots`,
        {
          sortBy: sortBy,
          sortOrder: sortOrder,
          date: date,
          page: pageIndex + 1,
          limit: pageSize,
          doc_type:
            selectedDocTypeOption.toLowerCase() === "select doc type"
              ? null
              : selectedDocTypeOption,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`, // Include token in headers
            "Content-Type": "application/json", // Specify JSON format
          },
        }
      );

      // Assuming response.data is an object and the booked slots are under a property named 'appointments'
      setData(response.data.bookedSlots || []); // Set the fetched booked slots data
      setAllData(response.data);
    } catch (error) {
      console.error("Error fetching appointments", error);
      dispatch(setLoader(false));
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login"; // Redirect to login page
      }
    }
  };

  const deleteBookedAppointment = async () => {
    dispatch(setLoader(true));
    try {
      const response = await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/delete/booked/Appointment`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            slotId: SlotInfo.slotId,
          },
        }
      );
      if (response.data.code === 200) {
        toast.success("Appointment deleted and slot released.");
        fetchData();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete appointment.");
    } finally {
      dispatch(setLoader(false));
    }
  };

  const cancelAdminAppointment = async (slotRow) => {
    if (!slotRow?.slotId) return;
    dispatch(setLoader(true));
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/book-slot/${slotRow.slotId}/cancel`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(res.data?.message || "Appointment cancelled and slot released.");
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to cancel appointment.");
    } finally {
      dispatch(setLoader(false));
    }
  };

  useEffect(() => {
    if (
      selectedDocTypeOption.toLocaleLowerCase() !== "select doc type" &&
      selectedDocTypeOption !== ""
    ) {
      fetchData();
    }
  }, [
    pageIndex,
    pageSize,
    dispatch,
    selectDate,
    selectedDocTypeOption,
    sortBy,
    sortOrder,
  ]);

  function parseTime(timeStr) {
    // Convert time like "8:00AM" to a Date object
    const [time, meridian] = timeStr.split(/(?=[AP]M)/);
    const [hours, minutes] = time.split(":").map(Number);

    let date = new Date();
    date.setHours(meridian === "PM" ? hours + 12 : hours);
    date.setMinutes(minutes || 0);

    return date.getTime(); // Return timestamp for easier comparison
  }

  const filteredData = globalFilter
    ? data.filter(
        (row) =>
          row.supplierName.toLowerCase().includes(globalFilter.toLowerCase()) ||
          row.startTime
            .toString()
            .toLowerCase()
            .includes(globalFilter.toString().toLowerCase()) ||
          row.endTime
            .toString()
            .toLowerCase()
            .includes(globalFilter.toString().toLowerCase()) ||
          row.status
            .toString()
            .toLowerCase()
            .includes(globalFilter.toString().toLowerCase()) ||
          row.bin
            .toString()
            .toLowerCase()
            .includes(globalFilter.toString().toLowerCase()) ||
          row.pallet
            .toString()
            .toLowerCase()
            .includes(globalFilter.toString().toLowerCase()) ||
          row.supplierDescription
            .toString()
            .toLowerCase()
            .includes(globalFilter.toString().toLowerCase()) ||
          globalFilter.toString() === "bins" ||
          globalFilter.toString() === "pallets"
      )
    : data;

  const columns = [
    {
      accessorKey: "delete",
      header: "Actions",
      cell: ({ row }) => {
        const rowData = row.original;
        const canCancel =
          rowData.status !== "Cancelled" && rowData.status !== "GRN Completed";
        return (
          <div className="flex items-center gap-3">
            {canCancel && (
              <button
                type="button"
                onClick={() => cancelAdminAppointment(rowData)}
                className="px-2 py-0.5 text-xs font-semibold rounded bg-red-50 text-red-700 hover:bg-red-100 border border-red-200"
              >
                Cancel
              </button>
            )}
            <FaTrash
              title="Delete Appointment"
              className="text-red-600 cursor-pointer hover:text-red-800"
              onClick={() => {
                setIsModalOpen(!isModalOpen);
                setSlotInfo(rowData);
              }}
            />
          </div>
        );
      },
      enableSorting: false,
    },
    {
      accessorKey: "warehouse",
      header: "Plant",
      enableSorting: false,
      cell: (info) => info.getValue() || "-",
    },
    {
      accessorKey: "supplierName",
      header: "Supplier Name",
      sortingFn: "basic",
      enableSorting: true,
    },
    // {
    //   accessorKey: "supplierDescription",
    //   header: "Notes",
    //   enableSorting: false,
    // },
    {
      accessorKey: "doc_type",
      header: "Dock Type",
      enableSorting: false,
    },
    {
      accessorKey: "startDate",
      header: "Start Date",
      sortingFn: "datetime",
      enableSorting: false,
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
      enableSorting: true,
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
          return `${bin} bin${bin > 1 ? "s" : ""}`;
        } else if (pallet) {
          return `${pallet} pallet${pallet > 1 ? "s" : ""}`;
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
      accessorKey: "vehicleNumber",
      header: "Vehicle Number",
      sortingFn: "basic",

      enableSorting: false,
    },
    {
      accessorKey: "vehicleType",
      header: "Vehicle Type",
      sortingFn: "basic",

      enableSorting: false,
    },
    {
      accessorKey: "vehicleMode",
      header: "Vehicle Mode",
      sortingFn: "basic",

      enableSorting: false,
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

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        calendarRef.current &&
        !calendarRef.current.contains(event.target) &&
        inputRef.current &&
        !inputRef.current.contains(event.target)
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
      setSelectedDocTypeOption(
        docTypes.length > 0 ? docTypes[0]?.name : "Select Doc Type"
      );
    } catch (error) {
      console.error("Error fetching configuration:", error);
      setDocTypesError("Failed to load document types.");
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login"; // Redirect to login page
      }
    } finally {
      setDocTypesLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigurationData();
  }, [token]); // Only run once on component mount

  return (
    <Container  >
      <div className="p-4 h-[85vh] overflow-y-auto scroll-right-bar">
        <div className="mb-3 flex  items-center space-x-4">
          <h1 className="font-bold text-2xl">BOOKED APPOINTMENTS</h1>
        

          <div className="relative">
            <button
              className="p-2 font-medium h-11 text-lg rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between text-black w-48 hover:cursor-pointer"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
            >
              {selectedDocTypeOption || "Select Doc Type"}
              <ArrowDropDown />
            </button>

            {isDropdownOpen && (
              <ul
                onMouseLeave={() => setIsDropdownOpen(false)} // Properly handle mouse leave
                className="absolute bg-white border-2 border-orange-600 rounded-md w-48 mt-2 z-10"
              >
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
                        doc.isEnable
                          ? "hover:bg-orange-500 text-black"
                          : "text-gray-400 cursor-not-allowed"
                      }`}
                      onClick={() =>
                        doc.isEnable && handleChangeDoctypeOption(doc.name)
                      }
                    >
                      {doc.name}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          <div className=" relative">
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
        <div className="overflow-x-auto scrollbar-thin w-[1250px] ">
        <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const isSorted = sortBy === header.column.id;
                    const newSortOrder =
                      isSorted && sortOrder === "asc" ? "desc" : "asc";

                    return (
                      <th
                        key={header.id}
                        className="px-6 py-3 text-left text-sm font-semibold text-gray-600 uppercase tracking-wider"
                      >
                        <div className="flex items-center">
                          {/* Display column header text */}
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}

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
                                sortOrder === "asc" ? (
                                  <FaSortUp />
                                ) : (
                                  <FaSortDown />
                                )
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
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between items-center mt-4">
          <div>
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className={`px-4 py-2 ml-2 border rounded ${
                !table.getCanPreviousPage()
                  ? "border-gray-300 bg-gray-200 cursor-not-allowed text-gray-400"
                  : "border-orange-500 bg-orange-600 text-white"
              }`}
            >
              Previous
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className={`px-4 py-2 ml-2 border rounded ${
                !table.getCanNextPage()
                  ? "border-gray-300 bg-gray-200 cursor-not-allowed text-gray-400"
                  : "border-orange-500 bg-orange-600 text-white"
              }`}
            >
              Next
            </button>
          </div>
          <div>
            <span>
              Page{" "}
              <strong>
                {pageIndex + 1}
                of {table.getPageCount()}
              </strong>{" "}
            </span>
            <select
              value={pageIndex + 1}
              onChange={(e) => handlePageChange(Number(e.target.value))}
              className="p-2 border border-gray-300 rounded ml-2"
            >
              {Array.from(
                { length: table.getPageCount() },
                (_, index) => index + 1
              ).map((page) => (
                <option key={page} value={page}>
                  Page {page}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white w-96 p-6 rounded-lg shadow-lg animate-scaleIn">
            <h2 className="text-2xl font-semibold text-gray-800 mb-4">
              Confirm Deletion
            </h2>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this Appointment? This action
              cannot be undone.
            </p>
            <div className="flex justify-end gap-4">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteBookedAppointment();
                  setIsModalOpen(false);
                }}
                className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 transition"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </Container>
  );
};

export default AdminBookedAppointments;
