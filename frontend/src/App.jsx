import { Toaster } from "react-hot-toast";
import MyRouteFile from "./my-route-file";
import LoaderGlobal from "./Global/LoaderGlobal";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setLoader } from "./utils/redux/loaderSlice";
import { useLocation } from "react-router-dom";
import { setSelectedDate } from "./utils/redux/store";

function App() {
  const today = useSelector((state) => state.calendar.today);
  const dispatch=useDispatch()
  const location = useLocation();
  useEffect(()=>{
    dispatch(setLoader(true))
    // dispatch(setSelectedDate(today))
    setInterval(() => {
      dispatch(setLoader(false))
    }, 3000);
  },[location])
  return (
    <div className={`bg-gray-100`}>
      <LoaderGlobal/>
       <Toaster position="top-right" reverseOrder={false} />
      <MyRouteFile />
    </div>
  );
}

export default App;
