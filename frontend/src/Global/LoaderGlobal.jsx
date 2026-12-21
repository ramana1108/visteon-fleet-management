// src/components/LoaderGlobal.js
import React from 'react';
import { useSelector } from 'react-redux';
import Loader from '../components/loader';

const LoaderGlobal = () => {
  const loader = useSelector((state) => state.loader); // Select loader state

  return (
    <>
      {/* Other components */}
      {loader && <Loader />} {/* Render loader based on state */}
      {/* Rest of your application */}
    </>
  );
};

export default LoaderGlobal;
