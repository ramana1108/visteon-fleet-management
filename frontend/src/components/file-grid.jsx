// FileGrid.jsx
import React from 'react';
import { useSelector } from 'react-redux';
import { FaFileAlt } from 'react-icons/fa';

const FileGrid = () => {
  const files = useSelector((state) => state.files);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {files.map((file, index) => (
        <div
          key={index}
          className="flex items-center p-4 border border-gray-200 rounded bg-gray-50"
        >
          <FaFileAlt className="text-gray-600 mr-3 text-xl" />
          <span className="text-gray-800">{file.name}</span>
        </div>
      ))}
    </div>
  );
};

export default FileGrid;
