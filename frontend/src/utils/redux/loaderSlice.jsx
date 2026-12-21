// src/slices/loaderSlice.js
import { createSlice } from '@reduxjs/toolkit';

const loaderSlice = createSlice({
  name: 'loader',
  initialState: false, // Initial loading state
  reducers: {
    setLoader: (state, action) => {
      return action.payload; // Update loading state
    },
  },
});

// Export the action
export const { setLoader } = loaderSlice.actions;

// Export the reducer
export default loaderSlice.reducer;
