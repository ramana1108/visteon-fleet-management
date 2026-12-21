import React, { useState, useEffect } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
} from "@tanstack/react-table";
import Container from "../components/container";
import { FaSortDown, FaSortUp, FaSearch, FaTrash, FaKey, FaUserPlus } from "react-icons/fa";
import axios from "axios";
import { useDispatch } from "react-redux";
import { setLoader } from "../utils/redux/loaderSlice"; // Import your action to set loader
import toast from "react-hot-toast";
import SupplierPasswordModal from "./SupplierPasswordModal";

const TableComponent = () => {
  const [data, setData] = useState([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [pageIndex, setPageIndex] = useState(0);
  const token = localStorage.getItem("accessToken");
  const dispatch = useDispatch();
  const [allData, setAllData] = useState();
const[isModalOpen,setIsModalOpen]=useState(false)
const [supplierInfo,setSupplierInfo]=useState({})
const [passwordModal, setPasswordModal] = useState({
  isOpen: false,
  mode: "reset",
  supplier: null,
});
 const fetchData = async () => {
      dispatch(setLoader(true)); // Show loader
      try {
        const response = await axios.get(
          `${import.meta.env.VITE_API_URL}/api/suppliers`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            params: {
              page: pageIndex + 1, // Fetch current page (1-based)
              limit: pageSize, // Fetch current page size
            },
          }
        );
        setData(response.data.suppliers); // Update state with fetched data
        setAllData(response.data); // Store all data including pagination info
        console.log("Fetched Data:", response.data.suppliers);
      } catch (error) {
        console.error("Error fetching suppliers", error);
        if (error.response && error.response.status === 400) {
          // Token might be expired or invalid
          toast.error('Session expired. Please log in again.');
          window.location.href = "/login"; // Redirect to login page
        }
      } finally {
        dispatch(setLoader(false)); // Hide loader
      }
    };
  useEffect(() => {
   

    fetchData();
  }, [pageIndex, pageSize, token, dispatch]); // Fetch data on dependency changes


  const deleteSupplier=async(data)=>{
    dispatch(setLoader(true));
    try {
      const response=await axios.delete(`${import.meta.env.VITE_API_URL}/api/supplier/delete`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            email:supplierInfo.email
          },
        }


      )
      console.log("response",response)
      if(response.data.code===200){
        fetchData()
        
        dispatch(setLoader(false));
        
      }
    } catch (error) {
      console.log("Error in delete api",error)
    }
  }

  const filteredData = globalFilter
    ? data.filter((row) =>
        (row.email || "").toLowerCase().includes(globalFilter.toLowerCase())
    || (row.name || "").toLowerCase().includes(globalFilter.toLowerCase())
    || (row.phoneNo || "").toString().toLowerCase().includes(globalFilter.toString().toLowerCase())
      )
    : data;

  const columns = [
    { accessorKey: "srNo", header: "Sr. No.", sortingFn: "basic" },
    { accessorKey: "email", header: "Email", enableSorting: false },
    { accessorKey: "name", header: "Name", sortingFn: "basic" },
    { accessorKey: "phoneNo", header: "Phone No.", enableSorting: false },
    {
      accessorKey: "passwordAction",
      header: "Password",
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() =>
            setPasswordModal({
              isOpen: true,
              mode: "reset",
              supplier: row.original,
            })
          }
          className="px-2.5 py-1 rounded text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 flex items-center gap-1"
        >
          <FaKey size={11} /> {row.original.hasPassword ? "Reset" : "Set"}
        </button>
      ),
      enableSorting: false,
    },
    {
      accessorKey: "delete",
      header: "Delete", // Keep header as "Delete" or customize
      cell: ({ row }) => (
        <FaTrash
          className="text-red-600 cursor-pointer hover:text-red-800"
          onClick={() =>{
            console.log("row delte",row.original,isModalOpen)

            // deleteSupplier(row.original)
            setIsModalOpen(!isModalOpen)
            setSupplierInfo(row.original)
          }}
        />
      ),
      enableSorting: false,
    },
  ];

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      pagination: { pageSize, pageIndex },
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true, // Enable manual pagination
    pageCount:allData?.totalPages, // Update pageCount based on data length
  });

  const handlePageChange = (page) => {
    setPageIndex(page - 1); // Update pageIndex based on selected page
  };

  return (
    <Container>
      <div className="p-4 h-[85vh] overflow-y-auto scroll-right-bar">
        <div className="mb-3 flex flex-wrap w-full justify-between items-center gap-3">
          <h1 className="font-bold text-2xl">SUPPLIER LIST</h1>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() =>
                setPasswordModal({ isOpen: true, mode: "create", supplier: null })
              }
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white flex items-center gap-1.5"
            >
              <FaUserPlus /> Create Supplier
            </button>
            <div className="flex">
              <FaSearch className="m-2" />
              <input
                type="text"
                placeholder="Search Email..."
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                className="p-1 outline-none border-b-2 border-gray-400 bg-transparent"
              />
            </div>
          </div>
        </div>
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-6 py-3 text-left text-sm font-semibold text-gray-600 uppercase tracking-wider cursor-pointer"
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    <div className="flex items-center">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {{
                        asc: <FaSortUp />,
                        desc: <FaSortDown />,
                      }[header.column.getIsSorted()] ?? null}
                    </div>
                  </th>
                ))}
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
        <div className="flex justify-end items-center mt-4">
          <div>
            <span>
              Page{" "}
              <strong>
                {pageIndex + 1} of {table.getPageCount()}
              </strong>{" "}
            </span>
            <select
              value={pageIndex + 1}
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
      {isModalOpen && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
    <div className="bg-white w-96 p-6 rounded-lg shadow-lg animate-scaleIn">
      <h2 className="text-2xl font-semibold text-gray-800 mb-4">Confirm Deletion</h2>
      <p className="text-gray-600 mb-6">
        Are you sure you want to delete this supplier? This action cannot be undone.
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
            deleteSupplier();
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

      <SupplierPasswordModal
        isOpen={passwordModal.isOpen}
        mode={passwordModal.mode}
        supplier={passwordModal.supplier}
        authHeaders={{ Authorization: `Bearer ${token}` }}
        onClose={() =>
          setPasswordModal({ isOpen: false, mode: "reset", supplier: null })
        }
        onSuccess={fetchData}
      />

    </Container>
  );
};

export default TableComponent;
