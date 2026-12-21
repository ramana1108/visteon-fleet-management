import React, { useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { setToday, setSelectedDate } from "../utils/redux/store";
import dayjs from "dayjs";
import { GrFormNext, GrFormPrevious } from "react-icons/gr";
import { generateDate, months } from "../utils/utils";
import cn from "./cn"; // Assuming this is a utility function for class names
import { setLoader } from "../utils/redux/loaderSlice";
import { useLocation } from "react-router-dom";

const Calendar = () => {
  const dispatch = useDispatch();
  const today = useSelector((state) => state.calendar.today);
  const selectedDate = useSelector((state) => state.calendar.selectedDate);
  const currentDate = dayjs();
  const location=useLocation()
  // Define the range of selectable dates (today and next three days)
  const isSelectableDate = (date) => {
    const daysDifference = date
      .startOf("day")
      .diff(currentDate.startOf("day"), "day");
    if (
      location.pathname === "/allbookedappointments" ||
      location.pathname === "/bookedappointments"
    ) {
      return daysDifference <= 3;
    }
    return daysDifference >= 0 && daysDifference <= 3;
  };

  const handleDateClick = (date) => {
    // Only allow click if the date is today or within the next three days
    if (isSelectableDate(date)) {
      
      dispatch(setSelectedDate(date));
    }
  };

  useEffect(() => {
    if (selectedDate) {
      const loaderTimeout = setTimeout(() => {
        dispatch(setLoader(false)); // Stop loader after 3 seconds
      }, 3000);

      // Cleanup the timeout to avoid memory leaks
      return () => clearTimeout(loaderTimeout);
    }
  }, [selectedDate, dispatch]); // Only run when selectedDate changes


  return (
    <div className="p-4 rounded-xl bg-white shadow-lg">
      <div className="flex justify-between items-center mb-2">
        <h1 className="select-none font-semibold text-lg">
          {months[today.month()]}, {today.year()}
        </h1>
        <div className="flex gap-2 items-center">
          <GrFormPrevious
            className="w-5 h-5 cursor-pointer hover:scale-105 transition-transform"
            onClick={() => {
              dispatch(setToday(today.month(today.month() - 1)));
            }}
          />
          <h1
            className="cursor-pointer hover:scale-105 transition-transform"
            onClick={() => {
              dispatch(setToday(currentDate));
              dispatch(setSelectedDate(currentDate));
              localStorage.removeItem("selectedDate");
            }}
          >
            Today
          </h1>
          <GrFormNext
            className="w-5 h-5 cursor-pointer hover:scale-105 transition-transform"
            onClick={() => {
              dispatch(setToday(today.month(today.month() + 1)));
            }}
          />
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
                  currentMonth ? "" : "text-gray-400", // Grey out dates from other months
                  selectedDate.toDate().toDateString() ===
                    date.toDate().toDateString()
                    ? "bg-black text-white"
                    : "",
                  isSelectableDate(date)
                    ? "hover:bg-black hover:text-white cursor-pointer"
                    : "text-gray-300 cursor-not-allowed", // Grey out unselectable dates
                  "h-10 w-10 rounded-full grid place-content-center transition-all select-none relative"
                )}
                onClick={() => handleDateClick(date)}
              >
                {date.date()}
                {isToday && (
                  <div className="absolute bottom-[-6px] left-1/2 transform -translate-x-1/2 w-2 h-2 bg-orange-600 rounded-full"></div>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default Calendar;
