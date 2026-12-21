import React, { useEffect, useRef, useState } from 'react'
import Container from './container'
import StatsCard from './statscard'
import { useDispatch, useSelector } from 'react-redux';
import { ArrowDropDown } from '@mui/icons-material';
import { getCoreRowModel, getPaginationRowModel, getSortedRowModel } from '@tanstack/table-core';
import { FaSearch, FaSort, FaSortDown, FaSortUp } from 'react-icons/fa';
import Calendar from './calendar';
import { flexRender, useReactTable } from '@tanstack/react-table';
import OverviewStatsCard from './stats-card-overview-dashboard';
import { setLoader } from '../utils/redux/loaderSlice';
import axios from 'axios';
import toast from 'react-hot-toast';

const OverviewOfSlotBooking = ({dockType}) => {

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
    // const selectedDateForTable = selectDate && selectDate.format("DD-MM-YYYY") ;
   
    const token = localStorage.getItem("accessToken"); // Authorization token from localStorage
    const [docTypeOptions,setDocTypeOptions]=useState([])

    const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
    const [selectedDocTypeOption, setSelectedDocTypeOption] = React.useState(dockType);
    const handleChangeDoctypeOption = (value) => {
      setSelectedDocTypeOption(value);
      setIsDropdownOpen(false); // Close dropdown after selection
    };
    const today = useSelector((state) => state.calendar.today);
    const selectedDateForTable = today && today.format("DD-MM-YYYY")
    const [bookedSlotsData,setBookedSlotsData]=useState([])
  const [statusCounts,setStatusCounts]=useState()
  const [totalBookedSlotsCount,setTotalBookedSlotsCount]=useState(0)
const [sortBy, setSortBy] = useState("startTime"); // Default sorting column
const [sortOrder, setSortOrder] = useState("asc"); // Default order


  const getDailyBasisOverviewOfBookedSlot=async()=>{
    // dispatch(setLoader(true))
    try {
      const token = localStorage.getItem("accessToken");
      // const date = selectDate ? selectDate.format("YYYY-MM-DD") : "";
      const date = today ? today.format("YYYY-MM-DD") : "";
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/get/daily/slot-booking`,
        {
          sortBy:sortBy,
          sortOrder:sortOrder,
          page : pageIndex+1, 
          limit : pageSize,
          date: date,
          doc_type:dockType
         },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
       
        }
      );
    console.log("getDailyBasisOverviewOfBookedSlot",response)
    
    if(response && response?.data){
      setBookedSlotsData(response?.data?.bookedSlot || [])
      setStatusCounts(response?.data?.statusCounts)
      setTotalBookedSlotsCount(response?.data?.count)
      setAllData(response?.data)
      // dispatch(setLoader(false))
    }
    } catch (error) {
     
      console.error("Error fetching booked slots:", error);
      // dispatch(setLoader(false))
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
        // dispatch(setLoader(false))
      }
    } 
  }

useEffect(()=>{
getDailyBasisOverviewOfBookedSlot()
},[selectDate,dockType,sortBy,sortOrder,pageIndex])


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
        ? bookedSlotsData?.filter((row) =>
            row.supplierName.toLowerCase().includes(globalFilter.toLowerCase())
        || row.startTime.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
        || row.endTime.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
        || row.status.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
        ||  row.bin.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
        || row.pallet.toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
         || globalFilter.toString()==="bins" || globalFilter.toString()==="pallets"
      )
        : bookedSlotsData || [];

        const columns = [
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
          },
        ];
      const table = useReactTable({
        data: Array.isArray(filteredData) ? filteredData : [],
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


     useEffect(()=>{
      console.log("Global Filter",globalFilter)
     },)
    

     const handlePageChange = (page) => {
      setPageIndex(page - 1); // Update pageIndex based on selected page
    };
  


  return (
    <Container className='overflow-auto scrollbar-thin px-6 py-8 ' >
        <div className=' flec flex-col  ' >
            <div className=' flex items-center w-full  py-8  justify-center gap-5  ' >

            <div className="relative">
  <button
    className="p-2 font-medium text-lg text-center rounded-md bg-white border-2 border-orange-600 outline-none flex justify-center text-black w-48 hover:cursor-pointer"
    // onClick={() => setIsDropdownOpen((prev) => !prev)}
   
  >
    {selectedDocTypeOption || "Select Doc Type"}
    {/* <ArrowDropDown/> */}
  </button>

  {/* {isDropdownOpen && (
    <ul
    onMouseLeave={() => setIsDropdownOpen(false)} // Properly handle mouse leave
    className="absolute bg-white border-2 border-orange-600 rounded-md w-48 mt-2 z-10">
      {docTypeOptions.map((doc) => (
        <li
          key={doc.name}
          className={`p-2 cursor-pointer ${
            doc.isEnable ? "hover:bg-orange-500 text-black" : "text-gray-400 cursor-not-allowed"
          }`}
          onClick={() => doc.isEnable && handleChangeDoctypeOption(doc.name)}
        >
          {doc.name}
        </li>
      ))}
    </ul>
  )} */}
</div>

  <div className="flex-grow relative">
    <input
    disabled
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

            </div>
          
            <div className="flex flex-row  gap-6 mb-4">
            <OverviewStatsCard title={"Total Booking" } count={totalBookedSlotsCount ? totalBookedSlotsCount :0}  />
            <OverviewStatsCard title={"Started" }  count={statusCounts &&  statusCounts?.shipmentInTransit? statusCounts?.shipmentInTransit: 0}  />
            <OverviewStatsCard title={"In progress" } count={statusCounts &&  statusCounts?.gateEntryInProgress ? statusCounts?.gateEntryInProgress : 0}  />
            <OverviewStatsCard title={"Completed" }  count={statusCounts &&  statusCounts?.grnCompleted? statusCounts?.grnCompleted: 0}  />
            <OverviewStatsCard title={"Delayed" } count={statusCounts &&  statusCounts?.totalDelayed? statusCounts?.totalDelayed : 0}  />
                     </div>
           <div></div>
           <div>
           <div className="py-5 px-5 mb-6 ">
      <div className="mb-4 flex w-full items-center space-x-4 justify-end ">


  <div className="flex items-center ">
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
                                     getDailyBasisOverviewOfBookedSlot()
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
                
                {pageIndex +1}
                 of{" "}
                {table.getPageCount()}
              </strong>{" "}
            </span>
            <select
              value={pageIndex+1}
              onChange={(e) => handlePageChange(Number(e.target.value))}
              className="p-2 border border-gray-300 rounded ml-2"
            >
             {Array.from({ length: table.getPageCount() }, (_, index) => index + 1).map((page) => (
                <option key={page} value={page}>
                  Page {page}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
           </div>



        </div>
    </Container>
  )
}

export default OverviewOfSlotBooking