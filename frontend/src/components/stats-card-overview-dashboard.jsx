import React from 'react';
import { CircularProgressbar, CircularProgressbarWithChildren, buildStyles } from 'react-circular-progressbar';
import 'react-circular-progressbar/dist/styles.css';

const OverviewStatsCard = ({ title, count="", percentage = 0, isHitAndMiss = false ,hitPercentage=0,missPercentage=0}) => {
  // Determine color based on title and isHitAndMiss condition
  const totalPercentage = hitPercentage + missPercentage;

  return (
    <>
      {/* Render Default Card */}
      {!isHitAndMiss ? (
        <div
          className="bg-[#F3F4F6] rounded-lg p-5 flex justify-between items-center flex-col w-1/2"
          style={{ boxShadow: '0px 4px 4px #00000040' }}
        >
          <div className="text-xl text-[#1F2937] font-bold pb-4">{title}</div>
          {
          // percentage === 0 ?
          count!==""?
           (
            <div className="text-3xl text-orange-600 font-bold pb-2">{count}</div>
          ) : (
            <div style={{ width: 50, height: 50 }}>
              <CircularProgressbar
                value={percentage}
                strokeWidth={15}
                text={`${percentage}%`}
                styles={buildStyles({
                  textColor: "#F97316",
                  pathColor: "#F97316",
                  trailColor: '#D1D5DB',
                  textSize: '24px',
                })}
              />
            </div>
          )}
        </div>
      ) : (
        // Render Hit and Miss Cards
        // <div className="flex bg-[#F3F4F6] justify-center  items-center w-full rounded-lg p-5"
        // style={{ boxShadow: '0px 4px 4px #00000040' }}
        // >
        //   {/* Hit Card */}
        //   <div
        //     className="  flex justify-between items-center flex-col flex-1 "
            
        //   >
        //     <div className="text-xl text-[#1F2937] font-bold pb-4">Hit</div>
        //     <div style={{ width: 50, height: 50 }}>
        //       <CircularProgressbar
        //         value={hitPercentage}
        //         strokeWidth={15}
        //         text={`${hitPercentage}%`}
        //         styles={buildStyles({
        //           textColor: '#28A745', // Green for Hit
        //           pathColor: '#28A745',
        //           trailColor: '#D1D5DB',
        //           textSize: '24px',
        //         })}
        //       />
        //     </div>
        //   </div>

        //   {/* Miss Card */}
        //   <div
        //      className="  flex justify-between items-center flex-col flex-1 "
        //   >
        //     <div className="text-xl text-[#1F2937] font-bold pb-4">Miss</div>
        //     <div style={{ width: 50, height: 50 }}>
        //       <CircularProgressbar
        //         value={missPercentage}
        //         strokeWidth={15}
        //         text={`${missPercentage}%`}
        //         styles={buildStyles({
        //           textColor: '#DC2626', // Red for Miss
        //           pathColor: '#DC2626',
        //           trailColor: '#D1D5DB',
        //           textSize: '24px',
        //         })}
        //       />
        //     </div>
        //   </div>
        // </div>

        <div
        className="flex bg-[#F3F4F6] justify-center items-center w-full rounded-lg p-5"
        style={{ boxShadow: '0px 4px 4px #00000040' }}
      >
        {/* Combined Circle */}
        <div className="flex justify-center items-center flex-col w-1/2">
          <div className="text-xl text-[#1F2937] font-bold pb-4">Hit & Miss</div>
          <div style={{ position: 'relative', width: 50, height: 50 }}>
            <CircularProgressbarWithChildren
            strokeWidth={15}
              value={100} // Outer circle always at 100%
              styles={buildStyles({
                pathColor: '#D1D5DB', // Trail circle background
                trailColor: '#D1D5DB',
                strokeLinecap: 'butt',
              })}
            >
              {/* Hit Progress */}
              <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
                <CircularProgressbarWithChildren
                 strokeWidth={15}
                  value={totalPercentage} // Total percentage
                  styles={buildStyles({
                    pathColor: '#28A745', // Green for Hit
                    trailColor: 'transparent',
                    strokeLinecap: 'butt',
                  })}
                />
              </div>
  
              {/* Miss Progress */}
              <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
                <CircularProgressbarWithChildren
                 strokeWidth={15}
                  value={missPercentage} // Miss percentage
                  styles={buildStyles({
                    pathColor: '#DC2626', // Red for Miss
                    trailColor: 'transparent',
                    strokeLinecap: 'butt',
                  })}
                />
              </div>
  
              {/* Inner Text */}
              
            </CircularProgressbarWithChildren>
          </div>
        </div>
        <div className='flex flex-col items-center justify-center gap-2' >
        <div className="text-md font-bold text-[#28A745]">
                Hit: {hitPercentage}%
              </div>
              <div className="text-md font-bold text-[#DC2626]">
                Miss: {missPercentage}%
              </div>
        </div>
      </div>

      )}
    </>
  );
};

export default OverviewStatsCard;
