import React, { useEffect, useState } from "react";
import { Carousel } from "@material-tailwind/react";
import Container from "../../components/container";
import OverviewOfSlotBooking from "../../components/overview-of-slot-booking";
import MonthlyOverview from "../../components/monthly-overview";
import WeeklyOverview from "../../components/weekly-overview";
import DailyOverview from "../../components/daily-overview";
import { ChevronLeft, ChevronRight } from "@mui/icons-material";
import toast from "react-hot-toast";
import axios from "axios";
import { useDispatch } from "react-redux";
import { setLoader } from "../../utils/redux/loaderSlice";
import { parseConfigurationResponse } from "../../utils/utils";

const OverviewSummary = () => {
  const [docksArray,setdocksArray]=useState([])
  const docks = ["dock", "dock2"]; // Array of dock types

  const token = localStorage.getItem("accessToken");
const dispatch=useDispatch()
const [configurationData, setConfigurationData] = useState(null);
  const fetchConfigurationData = async () => {
    // dispatch(setLoader(true))
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/get/configuration`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const { ok, configData, docTypes } = parseConfigurationResponse(response);
      if (ok) {
        setConfigurationData(configData);
        setdocksArray(docTypes);
      } else {
        setdocksArray([]);
      }
    } catch (error) {
      console.error('Error fetching configuration:', error);
      if (error.response && error.response.status === 400) {
        // Token might be expired or invalid
        toast.error('Session expired. Please log in again.');
        window.location.href = "/login"; // Redirect to login page
        // dispatch(setLoader(false))
      }
    }
  };

  useEffect(() => {
    
    fetchConfigurationData()
  }, [token,]); // Only run once on component mount

  return (
    <Container className="flex justify-center items-center"> {/* Align container */}
      <Carousel
        autoplay={true} // Enables auto sliding
        autoplayDelay={10000} // Delay between slides (3s)
        loop={true} // Enable infinite loop
        transition={{ type: "tween", duration: 0.5 }} // Smooth transition
        className="w-[100%] max-w-[1200px] bg-white rounded-lg shadow-lg  overflow-hidden" // Limit width and center carousel
        prevArrow={({ handlePrev }) => (
          <button
            onClick={handlePrev}
            className="absolute hidden  left-4 top-1/2 -translate-y-1/2 text-3xl rounded-full px-2 bg-orange-200 hover:bg-orange-300 text-orange-600 font-bold p-2 shadow-md transition-all duration-300"
          >
             <ChevronLeft fontSize="20px" />
          </button>
        )}
        nextArrow={({ handleNext }) => (
          <button
            onClick={handleNext}
            className="absolute hidden  right-4 top-1/2 -translate-y-1/2 text-3xl rounded-full px-2 bg-orange-200 hover:bg-orange-300 text-orange-600 font-bold p-2 shadow-md transition-all duration-300"
          >
           <ChevronRight fontSize="20px"  />
          </button>
        )}
        
        navigation={({ setActiveIndex, activeIndex, length }) => (
          <div className=" absolute bottom-0 py-4  justify-center items-center  bg-inherit w-full  left-1/2 flex -translate-x-1/2 gap-2 ">
            {new Array(length).fill("").map((_, i) => (
              <span
                key={i}
                onClick={() => setActiveIndex(i)}
                className={`block h-2 w-2 cursor-pointer rounded-full transition-all ${
                  activeIndex === i ? "bg-orange-500 w-4" : "bg-orange-300"
                }`}
              />
            ))}
          </div>
        )}

        // prevArrow={null} // Hides previous button
        // nextArrow={null} // Hides next button
        // navigation={null} // Hides navigation dots

      >
        {docksArray.map((dock, index) => (
          <div
            key={index}
            className="w-full flex justify-center items-center" // Center content
          >
            <div className="w-full h-full  p-4"> {/* Content wrapper with max width */}
              <OverviewOfSlotBooking dockType={dock.name} />
            </div>
          </div>
        ))}
        <MonthlyOverview/>
        <WeeklyOverview/>
        <DailyOverview/>
      </Carousel>
    </Container>
  );
};

export default OverviewSummary;
