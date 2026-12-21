import React, { useEffect, useState } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceDot } from "recharts";

const SingleLineChart = ({ chartData,title }) => {
  const [page, setPage] = useState(0); // Pagination state: 0 = Jan-Jun, 1 = Jul-Dec

  // Split data into two pages
  const paginatedData = title==="Monthlyy" ? (page === 0 ? chartData?.slice(0, 6) : chartData?.slice(6, 12)):chartData;

  useEffect(()=>{
    // console.log("DATTTTTTTTTTTT",chartData)
  })

  return (
    <div className="w-full">
    {title==="Monthlyy"  && <div className="flex justify-center items-center gap-4">
        <button
          onClick={() => setPage(0)}
          disabled={page === 0}
          className={`p-2 rounded-full text-white ${page === 0 ? "bg-orange-500" : "bg-gray-300 hover:bg-gray-400"}`}
        >
          <FaChevronLeft />
        </button>
        <button
          onClick={() => setPage(1)}
          disabled={page === 1}
          className={`p-2 rounded-full text-white ${page === 1 ? "bg-orange-500" : "bg-gray-300 hover:bg-gray-400"}`}
        >
          <FaChevronRight />
        </button>
      </div>}
      <div className='h-56' >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
        //  data={paginatedData} 
        data={paginatedData.length > 0 ? paginatedData : [{ name: "", value: 0 }]}
         margin={{ top: 20, right: 40,  bottom: 20 }}>
        
          {/* X and Y Axes */}
          <XAxis
  dataKey="name"
  tick={title === "Monthly" ? { fill: '#000', fontSize: 12 } : { fill: '#000' }}
  tickLine={false}
  axisLine={{ stroke: "#000" }}
  strokeWidth={1}
  padding={{ left: 20, right: 20 }}
  interval={0} // Ensure all ticks render
  angle={title === "Monthly" ? -45 : 0} // Rotate labels only for "Monthly"
  textAnchor={title === "Monthly" ? "end" : "middle"} 
/>

                      {/* X-Axis Label */}
                      <text
              x="50%"
              y="85%"
              textAnchor="middle"
              dy={30}
              fontSize="14"
              fill="#EA580C"
              className="font-semibold"
            >
              Months
            </text>

          <YAxis
            // tick={{ fill: "#666" }}
            tick={false}
            tickLine={false}
            axisLine={{ stroke: "#000000" }}
            strokeWidth={1}
            padding={{ top: 30 }} 
          />


<text
              x={-100} // Position the label slightly left
              y="20%"
              textAnchor="middle"
              fontSize="14"
              fill="#EA580C"
              transform="rotate(-90)" // Rotate vertically
              className="font-semibold"
            >
             TAT
            </text>

          {/* Line */}
          <Line
          
            type="linear" // Changed to make the line straight
            dataKey="value"
            stroke="#EA580C" // Orange line
            strokeWidth={3}
            // dot={{ stroke: "#EA580C", r: 4}} // Customize dots
            dot={({ cx, cy, value }) => (
              <g>
                <circle cx={cx} cy={cy} r={4} fill="#EA580C" />
                <text x={cx} y={cy - 10} textAnchor="middle" fontSize={12} fill="#000">
                  {value}
                </text>
              </g>
            )}
          />
          {/* Highlighted Point with value */}
          {/* <ReferenceDot
            x="Sep"
            y={503} // Hardcoded y value (you can modify this as per your data)
            r={6}
            fill="#EA580C"
            stroke="#EA580C"
            strokeWidth={2}
          >
            <text
              x="50%"
              y="-10"
              textAnchor="middle"
              className="text-sm text-orange-500"
            >
              503
            </text>
          </ReferenceDot> */}

          {/* Tooltip */}
          <Tooltip
           cursor={{ strokeDasharray: "3 3" }}
            />
          {/* X-Axis Label */}
          <text
              x="50%"
              y="100%"
              textAnchor="middle"
              dy={10}
              fontSize="14"
              fill="#EA580C"
              className="font-semibold"
            >
             {title}
            </text>
        </LineChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
};

export default SingleLineChart;
