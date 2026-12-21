import { configureStore, createSlice } from '@reduxjs/toolkit';
import dayjs from 'dayjs';
import loaderReducer from "./loaderSlice"
// Calendar Slice
const calendarInitialState = {
  today: dayjs(),
  selectedDate: dayjs(),
};

const calendarSlice = createSlice({
  name: 'calendar',
  initialState: calendarInitialState,
  reducers: {
    setToday: (state, action) => {
      state.today = action.payload;
    },
    setSelectedDate: (state, action) => {
      state.selectedDate = action.payload;
    },
  },
});

// Export calendar actions
export const { setToday, setSelectedDate } = calendarSlice.actions;

// File Slice
const fileSlice = createSlice({
  name: 'files',
  initialState: [],
  reducers: {
    addFiles: (state, action) => {
      return [...state, ...action.payload];
    },
    // Optionally, add more reducers if needed
  },
});

// Export file actions
export const { addFiles: addFilesAction } = fileSlice.actions; // Rename to avoid conflict

// Configure store
const store = configureStore({
  reducer: {
    calendar: calendarSlice.reducer,
    files: fileSlice.reducer,
    loader: loaderReducer,
    
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredPaths: ['calendar.today', 'calendar.selectedDate'], // Ignore paths if needed
      },
    }),
});

export default store;

