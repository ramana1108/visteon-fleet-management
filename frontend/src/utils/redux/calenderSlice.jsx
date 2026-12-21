import { createSlice } from "@reduxjs/toolkit";
import dayjs from "dayjs";

// Initial state for the calendar
const calendarInitialState = {
  today: dayjs(),
  selectedDate: dayjs(),
  availableSlots: [], // Add available slots in the initial state
};

const calendarSlice = createSlice({
  name: "calendar",
  initialState: calendarInitialState,
  reducers: {
    setToday: (state, action) => {
      state.today = action.payload;
    },
    setSelectedDate: (state, action) => {
      state.selectedDate = action.payload;
    },
    setAvailableSlots: (state, action) => {
      state.availableSlots = action.payload; // Add a reducer for available slots
    },
  },
});

// Export actions
export const { setToday, setSelectedDate, setAvailableSlots } =
  calendarSlice.actions;

// Export the reducer as default
export default calendarSlice.reducer;
