import React, { useEffect, useState } from 'react'
import Container from './container'
import StatsCard from './statscard'
import SingleLineChart from './line-chart';
import OverviewBarChart from './bar-chart';
import OverviewStatsCard from './stats-card-overview-dashboard';
import moment from 'moment';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import { setLoader } from '../utils/redux/loaderSlice';

const MonthlyOverview = () => {

    const docks = ["dock", "dock2"]; // Array of dock types
    const token = localStorage.getItem("accessToken");
    const [slotBookingMonthlyOverviewData,setSlotBookingMonthlyOverviewData]=useState()
    const [lineChartData, setLineChartData] = useState([]); // Initialize as empty array using useState
    const [barChartData, setBarChartData] = useState([]); // Similarly for barChartData
    const dispatch=useDispatch()
 const fetchData = async () => {
  // dispatch(setLoader(true))
            const today=new Date()
          try {
            const month = today.getMonth()+1; // Get the current month (1-12)
            const year = today.getFullYear(); // Get the current year (e.g. 2024)
    
            const response = await axios.get(
              `${import.meta.env.VITE_API_URL}/api/get/monthly-overview/slot-booking`,
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
                params: {
                  month: month,
                  year: year,
                   },
              }
            );
      
            if (response && response.data) {
              
              console.log("formatted data",response.data,response?.data?.monthlyTAT)
              setSlotBookingMonthlyOverviewData(response?.data)
             setLineChartData(response?.data?.monthlyTAT)
             setBarChartData(response?.data?.grnCompletedCountByMonth)
             if(response?.data?.monthlyTAT && response?.data?.grnCompletedCountByMonth){

              //  dispatch(setLoader(false))
             }

            } else {
              console.error('No data received from API');
              // dispatch(setLoader(false))
            }
          } catch (error) {
            console.error('Error fetching slot data:', error);
            if (error.response && error.response.status === 400) {
              // Token might be expired or invalid
              toast.error('Session expired. Please log in again.');
              window.location.href = "/login"; // Redirect to login page
              // dispatch(setLoader(false))
            }
          }
        };
      useEffect(() => {
       
      
        fetchData();
      }, [token]); // Re-fetch data whenever `currentDate` changes
      

  return (
   <Container>
    <div className=' flex bg-blue-200 flex-col px-6 py-8 overflow-auto scrollbar-thin max-h-[calc(100vh-100px)]  ' >
    
    <div className='flex justify-center items-center pb-2 text-orange-600 text-3xl font-bold'>
  <h1 style={{ textShadow: '2px 2px 4px rgba(0, 0, 0, 0.1)' }}>Monthly</h1>
</div>

    <div className="flex flex-row  gap-6 mb-4 py-4 ">
            <OverviewStatsCard title={"Total Booking" } count={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.count && Number(slotBookingMonthlyOverviewData?.count)}  />
            {/* <OverviewStatsCard title={"Hit" }  count={"1000"} percentage={75}  />
            <OverviewStatsCard title={"Miss" } count={"1000"}  /> */}
            <OverviewStatsCard isHitAndMiss={true} 
            hitPercentage={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.rates && Number(slotBookingMonthlyOverviewData?.rates?.hit)} 
            missPercentage={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.rates && Number(slotBookingMonthlyOverviewData?.rates?.miss)}
             />
            {
              
                docks && docks.length>0 &&slotBookingMonthlyOverviewData &&slotBookingMonthlyOverviewData?.dockUtilization?.length>0 &&
                slotBookingMonthlyOverviewData?.dockUtilization?.map((dock,index)=>(
                    <OverviewStatsCard key={index} title={`${dock.name} Utilization` }  percentage={dock?.TAT}  />
                )
                    
                )
            }
           
                     </div>
                     <div className=' flex items-center mb-4 gap-4 ' >

    <div className="bg-[#F3F4F6] shadow-md rounded-lg p-5 flex-1"
    style={{ boxShadow: '0px 4px 4px #00000040' }}
    >
        <SingleLineChart title={"Monthly"} chartData={lineChartData?.length>0 ? lineChartData : []} />
</div>
<div className="bg-[#F3F4F6] shadow-md rounded-lg p-5 flex-1"
style={{ boxShadow: '0px 4px 4px #00000040' }}
>
    <OverviewBarChart  title={"Monthly"} chartData={barChartData}/>
</div>
                     </div>

                     <div className="flex flex-row  gap-6 mb-4 py-4 ">
                     <OverviewStatsCard title={"Average Tat Time" } count={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.avgTATForCurrentMonth && slotBookingMonthlyOverviewData?.avgTATForCurrentMonth}  />
            <OverviewStatsCard title={"Start Time Delays" }  count={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.delays && slotBookingMonthlyOverviewData?.delays?.startDelay} />
            <OverviewStatsCard title={"End Time Delays" } count={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.delays && slotBookingMonthlyOverviewData?.delays?.endDelay}  />
            <OverviewStatsCard title={"Average Time Delays" } count={slotBookingMonthlyOverviewData && slotBookingMonthlyOverviewData?.averages && slotBookingMonthlyOverviewData?.averages?.averageTotalDelay}  />
           
           
                     </div>

    </div>
   </Container>
  )
}

export default MonthlyOverview