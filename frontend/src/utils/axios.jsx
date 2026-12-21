import axios from "axios";

axios.defaults.withCredentials = true;

axios.interceptors.response.use(
  response => response,
  error => {
    if (error.response && error.response.status === 400) {
      // Token might be expired or invalid
      alert('Session expired. Please log in again.');
      window.location.href = "/login"; // Redirect to login page
    }
    return Promise.reject(error);
  }
);
