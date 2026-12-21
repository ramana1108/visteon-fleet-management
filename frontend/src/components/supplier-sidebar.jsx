import React, { useState, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FaDownload, FaExclamationTriangle } from "react-icons/fa";
import Card from "./card";
import axios from "axios";
import { PDFDownloadLink } from "@react-pdf/renderer";
import SupplierReportPDF from "../PDF/reportPDF";
import { setLoader } from "../utils/redux/loaderSlice";
import { ArrowDropDown } from "@mui/icons-material";
import toast from "react-hot-toast";
import Calendar from "./calendar";
import DownloadReportCalendar from "./downloadReportCalendar";
import { getDocumentsForWarehouse, parseConfigurationResponse } from "../utils/utils";

// Helper function to format dates as dd.mm.yyyy
const formatDate = (dateString) => {
  const date = new Date(dateString);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();

  return `${day}.${month}.${year}`;
};

const SupplierRequests = ({ setDockType, setWarehouse }) => {
  const dispatch = useDispatch();
  const selectDate = useSelector((state) => state.calendar.selectedDate);
  const [cardsData, setCardsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const date = selectDate ? selectDate.format("YYYY-MM-DD") : "";
  const [supplierData, setSupplierData] = useState([]);
  const [countSupplierBookSlot, setCountSupplierBookSlot] = useState();
  const [countSupplierBookSlotForReport, setCountSupplierBookSlotForReport] = useState();
  const [compltedSlotData, setCompltedSlotData] = useState();
  const [noShowSlotData, setNOShowSlotData] = useState();
  const token = localStorage.getItem("accessToken"); // Authorization token from localStorage
  const [isModalOpenForDownloadreport, setIsModalOpenForDownloadreport] =
    useState(false);
  const [selectedStartDateForDownloadreport, setSelectedStartDateForDownloadreport] =
    useState(null);
    const [selectedEndDateForDownloadreport, setSelectedEndDateForDownloadreport] =
    useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState("Select Warehouse");
  const [isWarehouseDropdownOpen, setIsWarehouseDropdownOpen] = useState(false);
  const [docTypeOptions, setDocTypeOptions] = useState([]);
  const [docTypesLoading, setDocTypesLoading] = useState(true);
  const [docTypesError, setDocTypesError] = useState("");
const [loadingDataForPDF,setLoadingDataForPDF]=useState(false)
  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
  const [selectedDocTypeOption, setSelectedDocTypeOption] = React.useState("Select Doc Type");
  const handleChangeWarehouse = (warehouseName) => {
    setSelectedWarehouse(warehouseName);
    setIsWarehouseDropdownOpen(false);
    // Reset previously selected document type when warehouse changes
    setSelectedDocTypeOption("Select Doc Type");
    setDockType(null);
    if (setWarehouse) {
      setWarehouse(warehouseName);
    }
    const filteredDocs = getDocumentsForWarehouse(warehouses, warehouseName);
    setDocTypeOptions(filteredDocs);
  };
  const handleChangeDoctypeOption = (value) => {
    setSelectedDocTypeOption(value);
    setDockType(value);
    setIsDropdownOpen(false); // Close dropdown after selection
  };

  const fetchBookedSlots = async () => {
    dispatch(setLoader(true));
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
              selectedWarehouse.toLocaleLowerCase() === "select warehouse"
                ? null
                : selectedWarehouse,
            doc_type:
              selectedDocTypeOption.toLocaleLowerCase() === "select doc type"
                ? null
                : selectedDocTypeOption,
          },
        }
      );

      if (response) {
        const sortedSlots = response.data.bookedSlots;
        setCardsData(sortedSlots);
        setCountSupplierBookSlot(response.data.totalCount);
        
        dispatch(setLoader(false));
      }
    } catch (err) {
      setError("Failed to fetch booked slots");
      console.error("Error fetching booked slots:", err);
      if (err.response && err.response.status === 400) {
        // Token might be expired or invalid
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login"; // Redirect to login page
      }
    } finally {
      setLoading(false);
    }
  };

 

  useEffect(() => {
    fetchBookedSlots();
  }, [selectDate, selectedWarehouse, selectedDocTypeOption]);

  const fetchBookedSlotsForReport = async () => {
    setLoadingDataForPDF(true)
    try {
      const token = localStorage.getItem("accessToken");
      const startDate = selectedStartDateForDownloadreport
        ? selectedStartDateForDownloadreport.format("YYYY-MM-DD")
        : null;
        const endDate = selectedEndDateForDownloadreport
        ? selectedEndDateForDownloadreport.format("YYYY-MM-DD")
        : null;
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/get/book-slot/date-range`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            startDate: startDate,
            endDate:endDate,
            doc_type:
              selectedDocTypeOption.toLocaleLowerCase() === "select doc type"
                ? null
                : selectedDocTypeOption,
          },
        }
      );

      if (response) {
        setSupplierData(response.data.bookedSlots);
        setCompltedSlotData(response.data.completedCount);
        setNOShowSlotData(response.data.noShowCount);
        setCountSupplierBookSlotForReport(response.data.totalCount)
        setTimeout(() => {
          
          setLoadingDataForPDF(false)
        }, 1000);
      }
      else{
        setSupplierData([]);
        setCompltedSlotData(0);
        setNOShowSlotData(0);
        setCountSupplierBookSlotForReport(0) 
        setTimeout(() => {
          
          setLoadingDataForPDF(false)
        }, 1000);
      }
    } catch (err) {
      console.error("Error fetching booked slots:", err);
      setSelectedEndDateForDownloadreport(null)
      setSelectedStartDateForDownloadreport(null)
      setTimeout(() => {
          
        setLoadingDataForPDF(false)
      }, 1000);
    }
  };

  useEffect(() => {
    if(selectedStartDateForDownloadreport!==null && selectedEndDateForDownloadreport!==null ){

      fetchBookedSlotsForReport();
    }
  }, [selectedStartDateForDownloadreport,selectedEndDateForDownloadreport]);

  // Handler to remove card from the state
  const handleCardRemove = (slotId) => {
    setCardsData((prevCardsData) =>
      prevCardsData.filter((card) => card.slotId !== slotId)
    );
  };

  // function for configuration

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

      const { ok, enabledWarehouses, docTypes, errorMessage } = parseConfigurationResponse(response);
      if (!ok) {
        setDocTypesError(errorMessage);
        setWarehouses([]);
        setDocTypeOptions([]);
        setSelectedWarehouse("Select Warehouse");
        setSelectedDocTypeOption("Select Doc Type");
        setDockType(null);
        if (setWarehouse) setWarehouse(null);
        return;
      }

      setWarehouses(enabledWarehouses);
      if (enabledWarehouses.length > 0) {
        setSelectedWarehouse("Select Warehouse");
        setDocTypeOptions([]);
        setSelectedDocTypeOption("Select Doc Type");
        setDockType(null);
        if (setWarehouse) setWarehouse(null);
      } else {
        setSelectedWarehouse("Select Warehouse");
        setDocTypeOptions(docTypes);
        setSelectedDocTypeOption(
          docTypes.length > 0 ? docTypes[0]?.name : "Select Doc Type"
        );
        setDockType(docTypes.length > 0 ? docTypes[0]?.name : null);
      }
    } catch (err) {
      console.error("Error fetching configuration:", err);
      setDocTypesError("Failed to load document types.");
      if (err.response && err.response.status === 400) {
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

  // state and logic for dock type dropdowm

  const showDownloadButton =
    location.pathname === "/" || location.pathname === "/admin-dashboard";

  return (
    <div className="h-[85vh] overflow-y-auto flex flex-col shadow-md bg-white rounded-xl">
   
      {showDownloadButton && (
        <button
          className="h-10 absolute top-3 right-28 z-50 w-64 flex items-center justify-center text-orange-600 font-medium text-lg gap-4 border rounded-md border-black"
          disabled={loading}
          onClick={() => setIsModalOpenForDownloadreport(true)}
        >
          <FaDownload className="text-orange-500" size={20} />
          Download Report
        </button>
      )}
      <div className="p-4 pl-5 mb-2 font-bold text-md text-gray-600">
        <div className="w-full flex flex-col gap-3">
          <h1>SUPPLIER REQUESTS</h1>

          <div className="flex flex-wrap items-center gap-3">
            {/* Warehouse Dropdown */}
            <div className="relative">
              <button
                className="p-2 font-medium text-base rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between items-center text-black w-44 hover:cursor-pointer"
                onClick={() => setIsWarehouseDropdownOpen((prev) => !prev)}
              >
                <span className="truncate">{selectedWarehouse || "Select Warehouse"}</span>
                <ArrowDropDown />
              </button>

              {isWarehouseDropdownOpen && (
                <ul
                  onMouseLeave={() => setIsWarehouseDropdownOpen(false)}
                  className="absolute bg-white border-2 border-orange-600 rounded-md w-44 mt-2 z-20"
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

            {/* Doc Type Dropdown */}
            <div className="relative">
              <button
                className="p-2 font-medium text-base rounded-md bg-white border-2 border-orange-600 outline-none flex justify-between items-center text-black w-44 hover:cursor-pointer"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
              >
                <span className="truncate">{selectedDocTypeOption || "Select Doc Type"}</span>
                <ArrowDropDown />
              </button>

              {isDropdownOpen && (
                <ul
                  onMouseLeave={() => setIsDropdownOpen(false)} // Properly handle mouse leave
                  className="absolute bg-white border-2 border-orange-600 rounded-md w-44 mt-2 z-20"
                >
                  {docTypesLoading ? (
                    <li className="p-2 text-gray-500 text-sm">Loading document types...</li>
                  ) : docTypesError ? (
                    <li className="p-2 text-red-600 text-sm">{docTypesError}</li>
                  ) : warehouses.length > 0 && selectedWarehouse.toLocaleLowerCase() === "select warehouse" ? (
                    <li className="p-2 text-gray-500 text-sm">Please select a warehouse first</li>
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
          </div>
        </div>
        {selectDate && (
          <h2 className="text-sm mt-2">
            For {selectDate.format("DD MMMM YYYY")}
          </h2>
        )}
      </div>
      <div className="overflow-y-auto flex-1 scrollbar-thin  ">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <p>Loading...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-full text-red-500">
            <FaExclamationTriangle className="text-4xl mb-4" />
            <p>{error}</p>
          </div>
        ) : cardsData?.length > 0 ? (
          cardsData.map((card) => (
            <div key={card.slotId} className=" cursor-default ">
              <Card
                handleFetchBookedSlotDetails={fetchBookedSlots}
                slotId={card.slotId}
                date={formatDate(card.startDate)}
                startTime={card.startTime}
                supplierName={card.supplierName}
                supplierDescription={card.supplierDescription}
                vehicleNumber={card?.vehicleNumber}
                vehicleType={card?.vehicleType}
                vehicleMode={card?.vehicleMode}
                // supplierType={card.hasOwnProperty("bin") ? "bin":"pallet"}
                // numbers={card.hasOwnProperty("bin") ? card["bin"] : card["pallet"]}
                supplierType={
                  card.hasOwnProperty("bin") && card["bin"] > 0
                    ? "bin"
                    : "pallet"
                }
                numbers={
                  card.hasOwnProperty("bin") && card["bin"] > 0
                    ? card["bin"]
                    : card["pallet"]
                }
                onCardRemove={handleCardRemove}
                startDate={date}
                cardStatus={card.status}
                endTime={card.endTime}
                dcReport={card.dcReport || null}
                actStartTime={
                  card.actualStartTime !== null && card.actualStartTime
                }
              />
            </div>
          ))
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <FaExclamationTriangle className="text-4xl mb-4" />
            <p>No requests available</p>
          </div>
        )}
      </div>

      {isModalOpenForDownloadreport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white w-1/2 p-6 rounded-lg shadow-lg animate-scaleIn">
            <h2 className="text-2xl font-semibold text-gray-800 mb-4">
              Select Date
            </h2>
            <DownloadReportCalendar
              onStartDateSelect={setSelectedStartDateForDownloadreport}
              onEndDateSelect={setSelectedEndDateForDownloadreport}
            />
            <div className="flex justify-end gap-4 mt-6">
              <button
                type="button"
                onClick={() => setIsModalOpenForDownloadreport(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition"
              >
                Cancel
              </button>
              {selectedStartDateForDownloadreport && selectedEndDateForDownloadreport && (
                <PDFDownloadLink
                  document={
                    <SupplierReportPDF
                      selectDate={selectedStartDateForDownloadreport}
                      data={supplierData}
                      noShowCount={noShowSlotData}
                      completedCount={compltedSlotData}
                      slotBookedCount={countSupplierBookSlotForReport}
                    />
                  }
                  fileName={`supplier_report_${selectedStartDateForDownloadreport.format(
                    "YYYY-MM-DD"
                  )}.pdf`}
                >
                  {({ loading }) => (
                    <button
                      className="px-4 py-2 flex items-center justify-center bg-orange-600 text-white rounded-md hover:bg-orange-700 transition gap-2"
                      disabled={loadingDataForPDF}
                    >
                      <FaDownload size={18} />
                      {loadingDataForPDF ? "Generating PDF..." : "Download Report"}
                    </button>
                  )}
                </PDFDownloadLink>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SupplierRequests;
