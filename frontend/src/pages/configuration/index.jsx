import axios from 'axios';
import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { setLoader } from '../../utils/redux/loaderSlice';
import DynamicInputField from '../../components/dynamicInputField';
import toast from 'react-hot-toast';

const Configuration = () => {
  // State initialization
  const [binTime, setBinTime] = useState('');
  const [palletTime, setPalletTime] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [calendarInterval, setCalendarInterval] = useState('');
  const [isEditable, setIsEditable] = useState(false); // State to toggle edit mode
  const [configurationData, setConfigurationData] = useState(null); // Store fetched configuration data
  const [fields, setFields] = useState([
    { name: "", isEnable: true, startTime:"7",endTime:"20",error: false },
  ]);
  const [warehouses, setWarehouses] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");

  const token = localStorage.getItem("accessToken"); // Authorization token from localStorage
  const dispatch = useDispatch();

  // Handler to allow only numeric input and prevent invalid characters

  const fetchData = async () => {
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/get/configuration`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      // If data is received, update state
      if (!response || typeof response.data !== "object" || response.data === null || Array.isArray(response.data)) {
        console.error("Unexpected configuration API response:", response?.data);
        toast.error("Failed to fetch configuration: unexpected server response.");
        return;
      }

      if (response.data.status === "error" || !response.data.data || typeof response.data.data !== "object") {
        console.error("Configuration API returned an error or missing data:", response.data);
        toast.error(response.data.message || "Failed to fetch configuration data.");
        return;
      }

      const configData = response.data.data;
      setConfigurationData(configData);
      // Set the input fields based on the fetched data
      setBinTime(configData.binOriginalTime ?? configData.bin ?? '');
      setPalletTime(configData.palletOriginalTime ?? configData.pallet ?? '');
      setTimeSlot(configData.time_slot ?? '');
      setCalendarInterval(configData.calendar_interval ?? '');
      setBinView(configData.binTimeUnits || 'min');
      setPalletView(configData.palletTimeUnits || 'min');

      const docFields = configData.document;
      if (Array.isArray(docFields)) {
        setFields(
          docFields.map((doc) => ({
            name: typeof doc?.name === "string" ? doc.name : "",
            isEnable: doc?.isEnable ?? true,
            startTime: doc?.startTime ?? "7",
            endTime: doc?.endTime ?? "20",
            error: Boolean(doc?.error),
          }))
        );
      } else if (docFields === undefined || docFields === null) {
        setFields([{ name: "", isEnable: true, startTime: "7", endTime: "20", error: false }]);
      } else {
        console.error("Unexpected document format in configuration:", docFields);
        toast.error("Invalid dock type configuration format received.");
        setFields(docFields);
      }

      if (Array.isArray(configData.warehouses)) {
        setWarehouses(
          configData.warehouses.map((wh) => ({
            name: typeof wh?.name === "string" ? wh.name : "",
            isEnable: wh?.isEnable ?? true,
            documents: Array.isArray(wh?.documents)
              ? wh.documents.map((doc) => ({
                  name: typeof doc?.name === "string" ? doc.name : "",
                  isEnable: doc?.isEnable ?? true,
                  startTime: doc?.startTime ?? "7",
                  endTime: doc?.endTime ?? "20",
                  error: Boolean(doc?.error),
                }))
              : [],
          }))
        );
      } else {
        setWarehouses([]);
      }
    } catch (error) {
      console.error('Error fetching configuration:', error);
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
      }
    }
  };


  const handleNumericInput = (e, setValue) => {
    const value = e.target.value;
    if (/^\d*\.?\d*$/.test(value) || value === '') { // Allow numbers with decimals or empty string
      setValue(value);
    }
  };
  

  // Function to save updated configuration
  const convertToMinutes = (value,changeFor) => {
    console.log("Value",value)
    if (binView === 'sec'&& changeFor==="bin") {
      const result = value / 60; // Convert seconds to minutes
      return parseFloat(result.toFixed(2)); // Limit to 2 decimal places
    }
    if(palletView==="sec" && changeFor==="pallet")
    {
      const result = value / 60;
      return parseFloat(result.toFixed(2)); // Limit to 2 decimal places
    }
    return parseFloat(value);
     // Ensure consistent formatting for non-'sec' values
  };
  
  const handleConfiguration = async () => {
    if (warehouses.length > 0) {
      const hasInvalidWarehouseDoc = warehouses.some((wh) =>
        wh.documents.some(
          (doc) =>
            (typeof doc?.name === "string" ? doc.name.trim() : "") === "" ||
            doc?.error
        )
      );
      if (hasInvalidWarehouseDoc) {
        toast.error("Please fill all document type names and resolve duplicates before saving.");
        return;
      }
    } else if (!Array.isArray(fields)) {
      toast.error("Cannot save configuration: dock type fields must be a list.");
      return;
    }

    dispatch(setLoader(true)); // Show loader while saving

    const payload = {
      bin: convertToMinutes(binTime,"bin"),
      binOriginalTime:binTime,
      binTimeUnits:binView,
      pallet: convertToMinutes(palletTime,"pallet"),
      palletOriginalTime:palletTime,
      palletTimeUnits:palletView,
      time_slot: timeSlot,
      calendar_interval:calendarInterval,
      ...(warehouses.length > 0
        ? {
            warehouses: warehouses.map((wh) => ({
              name: wh.name,
              isEnable: wh.isEnable,
              documents: wh.documents.map((doc) => ({
                name: doc.name,
                isEnable: doc.isEnable,
                startTime: doc.startTime,
                endTime: doc.endTime,
              })),
            })),
          }
        : {
            document: fields.map((doc) => ({
              name: doc.name,
              isEnable: doc.isEnable,
              startTime: doc.startTime,
              endTime: doc.endTime,
            })),
          }),
    };

    try {
      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/set/binandpallet`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response && response.data?.status === "success") {
        console.log("Configuration saved successfully", response);
        toast.success("Configuration saved successfully");
        await fetchData();
        setIsEditable(false); // Exit edit mode after saving
      } else {
        console.error("Unexpected save configuration response:", response?.data);
        toast.error(response?.data?.message || "Failed to save configuration");
      }
    } catch (error) {
      console.error("Error saving configuration:", error);
      toast.error("Error saving configuration");
    } finally {
      dispatch(setLoader(false)); // Hide loader after the request
    }
  };

  // Fetch configuration data when component mounts
  useEffect(() => {
    
    fetchData();
  }, [token,]); // Only run once on component mount


  const [binView,setBinView]=useState("min")
  const [palletView,setPalletView]=useState("min")

  const handleBinViewChange = (selectedView) => {
    dispatch(setLoader(true));

    setBinView(selectedView);
    setTimeout(() => {
      dispatch(setLoader(false));
    }, 3000);
  };

  const handlePalletViewChange = (selectedView) => {
    dispatch(setLoader(true));

    setPalletView(selectedView);
    setTimeout(() => {
      dispatch(setLoader(false));
    }, 3000);
  };



  const handleInputChange = (e, index, fieldType) => {
    if (!Array.isArray(fields)) return;
    const updatedFields = fields.map((field, i) =>
      i === index ? { ...field, [fieldType]: e.target.value } : { ...field }
    );
  
    // Check if the entered name value already exists in the fields array
    if (fieldType === 'name') {
      const duplicateField = updatedFields.some(
        (field, i) => field.name === e.target.value && i !== index
      );
  
      // Set error if duplicate found
      if (duplicateField) {
        updatedFields[index].error = true;
        setErrorMessage("Docktype name must be unique");
      } else {
        updatedFields[index].error = false;
        setErrorMessage("");
      }
    }
  
    setFields(updatedFields);
  };
  

  // Handle the add button click
  const handleAddField = () => {
    if (!Array.isArray(fields)) return;
    if (fields.every(field => (typeof field?.name === "string" ? field.name : "").trim() !== "")) {  // Check if all fields are filled
      setFields([...fields, { name: "", isEnable: true, error: false,startTime:"7",endTime:"20" }]);
    }
  };

  // Handle the toggle enable/disable button click
  const handleToggleEnable = (index) => {
    if (!Array.isArray(fields)) return;
    const updatedFields = fields.map((field, i) =>
      i === index ? { ...field, isEnable: !field.isEnable } : field
    );
    setFields(updatedFields);
  };

  // Warehouse-specific handlers
  const handleToggleWarehouseEnable = (warehouseIndex) => {
    setWarehouses((prev) =>
      prev.map((wh, wIdx) =>
        wIdx === warehouseIndex ? { ...wh, isEnable: !wh.isEnable } : wh
      )
    );
  };

  const handleWarehouseDocInputChange = (warehouseIndex, e, docIndex, fieldType) => {
    const value = e.target.value;
    setWarehouses((prev) =>
      prev.map((wh, wIdx) => {
        if (wIdx !== warehouseIndex) return wh;
        const updatedDocs = wh.documents.map((doc, dIdx) =>
          dIdx === docIndex ? { ...doc, [fieldType]: value } : { ...doc }
        );
        if (fieldType === "name") {
          const isDuplicate = updatedDocs.some(
            (doc, dIdx) =>
              doc.name.trim().toLowerCase() === value.trim().toLowerCase() &&
              value.trim() !== "" &&
              dIdx !== docIndex
          );
          updatedDocs[docIndex].error = isDuplicate;
          setErrorMessage(isDuplicate ? "Document type name must be unique within the warehouse" : "");
        }
        return { ...wh, documents: updatedDocs };
      })
    );
  };

  const handleWarehouseAddDoc = (warehouseIndex) => {
    setWarehouses((prev) =>
      prev.map((wh, wIdx) => {
        if (wIdx !== warehouseIndex) return wh;
        const allFilled = wh.documents.every(
          (doc) => (typeof doc?.name === "string" ? doc.name : "").trim() !== ""
        );
        if (!allFilled) return wh;
        return {
          ...wh,
          documents: [
            ...wh.documents,
            { name: "", isEnable: true, startTime: "7", endTime: "20", error: false },
          ],
        };
      })
    );
  };

  const handleWarehouseToggleDocEnable = (warehouseIndex, docIndex) => {
    setWarehouses((prev) =>
      prev.map((wh, wIdx) => {
        if (wIdx !== warehouseIndex) return wh;
        return {
          ...wh,
          documents: wh.documents.map((doc, dIdx) =>
            dIdx === docIndex ? { ...doc, isEnable: !doc.isEnable } : doc
          ),
        };
      })
    );
  };

  const handleWarehouseRemoveDoc = (warehouseIndex, docIndex) => {
    setWarehouses((prev) =>
      prev.map((wh, wIdx) => {
        if (wIdx !== warehouseIndex) return wh;
        return {
          ...wh,
          documents: wh.documents.filter((_, dIdx) => dIdx !== docIndex),
        };
      })
    );
  };

  useEffect(()=>{
console.log("fields",fields)
},[fields])

  return (
    <div className="flex flex-col w-full gap-12 overflow-y-auto max-h-full scrollbar-none p-6 ">
      {/* Bin Time */}
      <div className="flex flex-col">
    <label className="text-gray-700 font-medium text-sm lg:text-base">
      <div className="flex items-center gap-10">
        <span>Bin Time</span>
        <select
          className="p-2 font-semibold rounded-md bg-orange-600 w-32 border-none outline-none text-white"
          value={binView}
          onChange={(e) => handleBinViewChange(e.target.value)}
          disabled={!isEditable}
        >
          <option value="min">Min</option>
          <option value="sec">Sec</option>
        </select>
      </div>
    </label>
    <input
      type="text"
      className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
      value={isEditable ? binTime : (configurationData ? (configurationData.binOriginalTime ?? configurationData.bin ?? '') : '')}
      onChange={(e) => handleNumericInput(e, setBinTime)}
      disabled={!isEditable}
    />
  </div>

      {/* Pallet Time */}
      <div className="flex flex-col">
    <label className="text-gray-700 font-medium text-sm lg:text-base">
      <div className="flex items-center gap-10">
        <span>Pallet Time</span>
        <select
          className="p-2 font-semibold rounded-md bg-orange-600 w-32 border-none outline-none text-white"
          value={palletView}
          onChange={(e) => handlePalletViewChange(e.target.value)}
          disabled={!isEditable}
        >
          <option value="min">Min</option>
          <option value="sec">Sec</option>
        </select>
      </div>
    </label>
    <input
      type="text"
      className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
      value={isEditable ? palletTime : (configurationData ? (configurationData.palletOriginalTime ?? configurationData.pallet ?? '') : '')}
      onChange={(e) => handleNumericInput(e, setPalletTime)}
      disabled={!isEditable}
    />
  </div>

      {/* Time Slot */}
      <div className="flex flex-col">
        <label className="text-gray-700 font-medium text-sm lg:text-base">
          Time Slot (in mins)
        </label>
        <input
          type="text"
          className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
          value={isEditable ? timeSlot : (configurationData ? configurationData.time_slot : '')}
          onChange={(e) => handleNumericInput(e, setTimeSlot)}
          min="1"
          disabled={!isEditable}
        />
      </div>
      <div className="flex flex-col">
        <label className="text-gray-700 font-medium text-sm lg:text-base">
         Calendar Interval (in mins)
        </label>
        <input
          type="text"
          className="mt-1 p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base"
          value={isEditable ? calendarInterval : (configurationData ? configurationData.calendar_interval : '')}
          onChange={(e) => handleNumericInput(e, setCalendarInterval)}
          min="1"
          disabled={!isEditable}
        />
      </div>

      {/* dynamic Field For Warehouses & DocType */}
      {warehouses.length > 0 ? (
        <div className="flex flex-col gap-6">
          <h2 className="text-gray-700 font-bold text-2xl">
            Warehouse & Document Type Configuration
          </h2>
          {warehouses.map((wh, wIdx) => (
            <div
              key={wh.name || wIdx}
              className="border border-gray-300 rounded-lg p-4 bg-white flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-gray-800 font-bold text-lg">
                    {wh.name}
                  </span>
                  <span
                    className={`text-xs px-2 py-1 rounded-full font-semibold ${
                      wh.isEnable
                        ? "bg-green-100 text-green-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {wh.isEnable ? "Available" : "Disabled"}
                  </span>
                </div>
                <button
                  className={`py-1.5 px-4 rounded-lg text-sm text-white ${
                    wh.isEnable ? "bg-red-600" : "bg-orange-400"
                  } disabled:opacity-50`}
                  disabled={!isEditable}
                  onClick={() => handleToggleWarehouseEnable(wIdx)}
                >
                  {wh.isEnable ? "Disable Warehouse" : "Enable Warehouse"}
                </button>
              </div>
              <DynamicInputField
                label={`${wh.name} Document Types`}
                fields={wh.documents}
                onInputChange={(e, dIdx, fieldType) =>
                  handleWarehouseDocInputChange(wIdx, e, dIdx, fieldType)
                }
                onAddField={() => handleWarehouseAddDoc(wIdx)}
                onToggleEnable={(dIdx) => handleWarehouseToggleDocEnable(wIdx, dIdx)}
                onRemoveField={(dIdx) => handleWarehouseRemoveDoc(wIdx, dIdx)}
                errorMessage={errorMessage}
                disabled={!isEditable}
              />
            </div>
          ))}
        </div>
      ) : (
        <DynamicInputField
          fields={fields}
          onInputChange={handleInputChange}
          onAddField={handleAddField}
          onToggleEnable={handleToggleEnable}
          errorMessage={errorMessage}
          disabled={!isEditable}
        />
      )}

      {/* Action Buttons */}
      <div className="flex w-full justify-end items-center gap-4">
        {isEditable ? (
          <>
            <button
              className="bg-orange-600 hover:bg-orange-500 text-white py-2 px-4 rounded-lg text-sm lg:text-base"
              onClick={handleConfiguration} // Save updated configuration
            >
              Save
            </button>
            <button
              className="bg-gray-400 hover:bg-gray-300 text-white py-2 px-4 rounded-lg text-sm lg:text-base"
              onClick={() => {
                setIsEditable(false);
                fetchData();
              }} // Exit edit mode without saving
            >
              Back
            </button>
          </>
        ) : (
          <button
            className="bg-blue-600 hover:bg-blue-500 text-white py-2 px-4 rounded-lg text-sm lg:text-base"
            onClick={() => setIsEditable(true)} // Enter edit mode
          >
            Edit
          </button>
        )}
      </div>
    </div>
  );
};

export default Configuration;
