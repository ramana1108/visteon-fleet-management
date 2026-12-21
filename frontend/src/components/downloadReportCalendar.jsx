import React, { useEffect, useState } from "react";
import dayjs from "dayjs";
import { GrFormNext, GrFormPrevious } from "react-icons/gr";
import { generateDate, months } from "../utils/utils";
import cn from "./cn"; // Utility function for conditional class names
import toast from "react-hot-toast";

const DownloadReportCalendar = ({ onStartDateSelect, onEndDateSelect }) => {
  const currentDate = dayjs();
  const [startDate, setStartDate] = useState(currentDate);
  const [endDate, setEndDate] = useState(currentDate);
useEffect(()=>{
  onStartDateSelect(currentDate)
   onEndDateSelect(currentDate)
},[])

  // Check if a date is selectable (allow all for now)
  const isSelectableDate = (date) => {
    return true;
  };

  // Handle start date selection
  const handleStartDateClick = (date) => {
    if (!isSelectableDate(date)) {
      toast.error("This date cannot be selected.");
      return;
    }
  
    setStartDate(date);
  
    // Ensure endDate is set before checking difference
    if (!endDate || date.isAfter(endDate)) {
      const newEndDate = date.clone().add(1, "day");
      setEndDate(newEndDate);
      onEndDateSelect(newEndDate);
    }
  
    // Check if difference exceeds 30 days
    if (endDate && endDate.diff(date, "days") > 30) {
      // toast.error("You can't select more than 30 days.");
      const newEndDate = date.clone().add(1, "day");
      setEndDate(newEndDate);
      onEndDateSelect(newEndDate);
    }
  
    onStartDateSelect(date);
  };
  


  const handleEndDateClick = (date) => {
    if (!isSelectableDate(date)) {
      toast.error("This date cannot be selected.");
      return;
    }
  
    if (date.isBefore(startDate)) {
      toast.error("End date cannot be before start date.");
      return;
    }
  
    if (date.diff(startDate, "days") > 30) {
      toast.error("End date cannot be more than 30 days after start date.");
      return;
    }
  
    setEndDate(date);
    onEndDateSelect(date);
  };
  

  const Calendar = ({ selectedDate, setSelectedDate, label ,handleDateClick}) => {
    const [today, setToday] = useState(selectedDate || currentDate);
  
    return (
      <div className="p-4 rounded-xl bg-white shadow-lg border border-gray w-full">
        <h2 className="text-center font-semibold mb-4">{label}</h2>
        <div className="flex justify-between items-center mb-2">
          <h1 className="select-none font-semibold text-lg">
            {months[today.month()]}, {today.year()}
          </h1>
          <div className="flex gap-2 items-center">
            <GrFormPrevious
             className="w-5 h-5 cursor-pointer hover:scale-105 transition-transform"
            onClick={() => setToday(today.subtract(1, "month"))} />
            <h1
            className="cursor-pointer hover:scale-105 transition-transform"
              onClick={() => {
                setToday(currentDate);
                setSelectedDate(currentDate);
              }}
            >
              Today
            </h1>
            <GrFormNext
             className="w-5 h-5 cursor-pointer hover:scale-105 transition-transform"
            onClick={() => setToday(today.add(1, "month"))} />
          </div>
        </div>
        <div className="grid grid-cols-7 mb-2">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
          <h1
            key={index}
            className="text-sm text-center text-gray-500 select-none"
          >
            {day}
          </h1>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {generateDate(today.month(), today.year()).map(
          ({ date, currentMonth, today: isToday }, index) => (
            <div
              key={index}
              className="text-center h-14 grid place-content-center text-lg border-t relative"
            >
              <div
                className={cn(
                  currentMonth ? "" : "text-gray-400",
                  selectedDate.toDate().toDateString() ===
                    date.toDate().toDateString()
                    ? "bg-black text-white"
                    : "",
                  isSelectableDate(date)
                    ? "hover:bg-black hover:text-white cursor-pointer"
                    : "text-gray-300 cursor-not-allowed",
                  "h-10 w-10 rounded-full grid place-content-center transition-all select-none relative"
                )}
                onClick={() => {
                  handleDateClick(date)
                }}
              >
                {date.date()}
                {/* {isToday && (
                  <div className="absolute bottom-[-6px] left-1/2 transform -translate-x-1/2 w-2 h-2 bg-orange-600 rounded-full"></div>
                )} */}
              </div>
            </div>
          )
        )}
      </div>
      </div>
    );
  };
  

  return (
    <div className="flex flex-col md:flex-row gap-4">
      <Calendar
        label="Start Date"
        selectedDate={startDate}
        setSelectedDate={setStartDate}
        handleDateClick={handleStartDateClick}
      />
      <Calendar
        label="End Date"
        selectedDate={endDate}
        setSelectedDate={setEndDate}
        handleDateClick={handleEndDateClick}
      />
    </div>
  );
};

export default DownloadReportCalendar;
