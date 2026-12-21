import { createSlice } from "@reduxjs/toolkit";

const fileSlice = createSlice({
  name: "files",
  initialState: [],
  reducers: {
    addFiles: (state, action) => {
      return [...state, ...action.payload];
    },
  },
});

export const { addFiles } = fileSlice.actions;
export default fileSlice.reducer;
