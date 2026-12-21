import React from 'react'


export const Supplier = () => {
  return (
    <>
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

    </>
   

  )
}
