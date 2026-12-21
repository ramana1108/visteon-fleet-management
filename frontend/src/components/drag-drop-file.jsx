import React, { useState } from "react";
import { useDropzone } from "react-dropzone";
import { FaUpload, FaTrash, FaCheck } from "react-icons/fa";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import { useDispatch } from "react-redux";
import { setLoader } from "../utils/redux/loaderSlice";

const FileUpload = () => {
  const [file, setFile] = useState(null);
const dispatch=useDispatch()
  const { getRootProps, getInputProps } = useDropzone({
    accept: {
      "application/vnd.ms-excel": [".xls"],
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
        ".xlsx",
      ],
      "text/csv": [".csv"],
    },
    onDrop: (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        setFile(acceptedFiles[0]);
      }
    },
    multiple: false, // Only accept one file at a time
    onDropRejected: (rejectedFiles) => {
      rejectedFiles.forEach((file) => {
        toast.error(
          `File ${file.name} is not a valid type. Accepted types: .xls, .xlsx, .csv.`
        );
      });
    },
  });

  const handleConfirm = async () => {
    dispatch(setLoader(true))
    if (file) {
      const formData = new FormData();
      formData.append("file", file); // Append the file to FormData

      try {
        // Send the file to the backend
        const response = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/upload-suppliers-data`,
          formData,
          {
            headers: {
              "Content-Type": "multipart/form-data", // Ensure the proper content type
            },
          }
        );

        // Handle success
        console.log(response.data);
        toast.success(response.data?.message || "File uploaded and processed successfully!");
        setFile(null); // Clear the file after upload
        dispatch(setLoader(false))
      } catch (error) {
        console.error("Error uploading file:", error);
        toast.error(error.response?.data?.message || "Failed to upload file. Please try again.");
        dispatch(setLoader(false))
      }
    } else {
      dispatch(setLoader(false))
      toast.error("No file selected.");
    }
  };

  const handleDelete = () => {
    setFile(null);
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      <Toaster position="top-right" reverseOrder={false} />
      <div
        {...getRootProps({
          className:
            "border-2 border-dashed border-orange-500 rounded-lg p-6 text-center cursor-pointer hover:bg-orange-100 transition-colors w-full",
        })}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center justify-center">
          <FaUpload size={48} className="text-orange-500" />
          <p className="mt-4 text-lg text-gray-700">
            Add Excel file here (.xls, .xlsx)
          </p>
        </div>
      </div>

      {file && (
        <div className="w-full space-y-2">
          <div className="flex items-center justify-between p-4 bg-gray-100 rounded-lg shadow">
            <span className="text-gray-800">{file.name}</span>
            <div className="flex space-x-2">
              <button
                className="text-green-600 hover:text-green-800"
                onClick={handleConfirm}
              >
                <FaCheck />
              </button>
              <button
                className="text-red-600 hover:text-red-800"
                onClick={handleDelete}
              >
                <FaTrash />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FileUpload;
