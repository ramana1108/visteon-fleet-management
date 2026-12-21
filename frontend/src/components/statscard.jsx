import React from 'react';

const StatsCard = ({ title,count }) => {
  return (
    <div className="bg-white shadow-md rounded-lg p-5 flex justify-between flex-col  w-1/2">
      <div className="text-xl text-gray-700 font-bold pb-4">{title}</div>
      <div className="text-3xl font-semibold pb-2">{count}</div>
      {/* <button className="flex items-center text-orange-500 font-normal">
        View More
        <svg
          className="ml-2 w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M5 12h14M12 5l7 7-7 7"
          ></path>
        </svg>
      </button> */}
    </div>
  );
};

export default StatsCard;


