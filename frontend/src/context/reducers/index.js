import { combineReducers } from "redux";
import userReducer from "./userReducer";

export const myReducer =combineReducers(
    {

        user:userReducer
    })