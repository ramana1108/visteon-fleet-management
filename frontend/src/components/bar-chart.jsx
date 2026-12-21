import React, { useState } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LabelList,
} from 'recharts';
import Loader from './loader';
import { Spinner } from 'react-activity';

const OverviewBarChart = ({ chartData,title }) => {
  const [page, setPage] = useState(0); // Page state: 0 = Jan-Jun, 1 = Jul-Dec

  // Get data for the current page
   // Split data into two pages
   const paginatedData = title==="Monthlyy" ? (page === 0 ? chartData?.slice(0, 6) : chartData?.slice(6, 12)):chartData;

  return (
     
    <div className="w-full">

{/* {
   !paginatedData?.length>0 && 
  
  <div className="fixed top-0 left-0 w-full h-full bg-black opacity-15 flex items-center justify-center z-50">
    <Spinner size={30} color="white" />
  </div>
} */}

      {/* Header and Pagination Buttons */}
    {title==="Monthlyy" &&  <div className="flex justify-center items-center gap-4 mb-4">
        <button
          onClick={() => setPage(0)}
          disabled={page === 0}
          className={`p-2 rounded-full text-white ${
            page === 0 ? 'bg-orange-500' : 'bg-gray-300 hover:bg-gray-400'
          }`}
        >
          <FaChevronLeft />
        </button>
        <button
          onClick={() => setPage(1)}
          disabled={page === 1}
          className={`p-2 rounded-full text-white ${
            page === 1 ? 'bg-orange-500' : 'bg-gray-300 hover:bg-gray-400'
          }`}
        >
          <FaChevronRight />
        </button>
      </div>}

      {/* Bar Chart */}
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            // data={paginatedData}
            data={paginatedData.length > 0 ? paginatedData : [{ name: "", value: 0 }]}
            // margin={{ top: 20, right: 40, left: 20, bottom: 20 }}
          >
            {/* Grid */}
            {/* <CartesianGrid strokeDasharray="3 3" vertical={false} /> */}
            
            {/* X-Axis */}
            <XAxis
  dataKey="name"
  tick={title === "Monthly" ? { fill: '#000', fontSize: 10 } : { fill: '#000' }}
  interval={0} // Ensure all ticks render
  angle={title === "Monthly" ? -45 : 0} // Rotate labels only for "Monthly"
  textAnchor={title === "Monthly" ? "end" : "middle"} // Adjust text alignment based on rotation
  tickLine={false}
  strokeWidth={1}
  axisLine={{ stroke: '#000' }}
  padding={{ left: 20, right: 20 }}
/>

            
            {/* Y-Axis */}
            <YAxis
              tick={false}
              tickLine={false}
              axisLine={{ stroke: "#000000" }}
              strokeWidth={1}
              padding={{ top: 20 }}
            />
<text
              x={-80} // Position the label slightly left
              y="25%"
              textAnchor="middle"
              fontSize="14"
              fill="#EA580C"
              transform="rotate(-90)" // Rotate vertically
              className="font-semibold"
            >
             No. of GRN Completed
            </text>
            {/* Tooltip */}
            <Tooltip cursor={{ fill: 'rgba(0,0,0,0.1)' }} />

            {/* Bars */}
            <Bar dataKey="value" fill="#EA580C"  >
            
  <LabelList dataKey="value" position="top" fill="#000" fontSize={12} />
</Bar>
            {/* <Bar dataKey="uv" fill="#EA580C"  /> */}
            {/* <Bar dataKey="dv" fill="#EA580C"  /> */}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* X-Axis Label */}
      <div className="text-center text-sm text-orange-600 font-semibold">{title}</div>
    </div>
  );
};

export default OverviewBarChart;
