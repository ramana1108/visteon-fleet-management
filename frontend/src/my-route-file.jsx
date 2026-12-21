import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Login } from "./pages/Login";
import { SignUp } from "./pages/SignUp";
import Sidebar from "./components/sidebar";
import Navbar from "./components/navbar";
import Dashboard from "./pages/Admin-Dashboard";
import { SupplierList } from "./pages/SupplierList";
import { RegisterSupplier } from "./pages/RegisterSupplier";
import { Provider } from "react-redux";
import store from "../src/utils/redux/store";
import SupplierDashboard from "./pages/Supplier-Dashboard";
import BookedAppointments from "./pages/Booked-AppointmentsPageForSuppliers";
import AdminBookedAppointments from "./pages/Booked-AppointmentsPageForAdmin";
import Configuration from "./pages/configuration";
import Calendar from "./components/calendar";
import CalendarSchedule from "./pages/calendar";
import OverviewSummary from "./pages/Overall-Summary";
import ScheduledAndBlocks from "./pages/ScheduledAndBlocks";


// Layout component to handle hiding the sidebar and navbar on specific routes
const Layout = ({ children }) => {
  const hideNavAndSidebar =
    window.location.pathname === "/login" ||
    window.location.pathname === "/sign-up";
  const currentRole = (localStorage.getItem("user_type") || "admin").toLowerCase();

  return (
    <div className="flex h-screen">
      {!hideNavAndSidebar && <Sidebar userType={currentRole} />}
      <div className="flex-1 flex flex-col">
        {!hideNavAndSidebar && <Navbar />}
        <main className="flex-1 p-4 overflow-hidden">{children}</main>
      </div>
    </div>
  );
};

const SupplierLayout = ({ children }) => {
  const hideNavAndSidebar =
    window.location.pathname === "/login" ||
    window.location.pathname === "/sign-up";

  return (
    <div className="flex h-screen">
      {!hideNavAndSidebar && <Sidebar userType="supplier" />}
      <div className="flex-1 flex flex-col">
        {!hideNavAndSidebar && <Navbar />}
        <main className="flex-1 p-4  overflow-hidden">{children}</main>
      </div>
    </div>
  );
};

// ProtectedRoute component to check for authentication
const ProtectedRoute = ({ children, requiredRole, allowPlantAdmin = false }) => {
  const token = localStorage.getItem("accessToken");
  const userType = (localStorage.getItem("user_type") || "").toLowerCase();

  if (!token) {
    return <Navigate to="/login" />;
  }

  if (requiredRole) {
    const allowed = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
    const hasAccess =
      allowed.includes(userType) ||
      (allowPlantAdmin && allowed.includes("admin") && userType === "plant_admin");
    if (!hasAccess) {
      if (userType === "supplier") return <Navigate to="/supplier-dashboard" />;
      if (userType === "plant_admin") return <Navigate to="/scheduled-blocks" />;
      return <Navigate to="/login" />;
    }
  }

  return children;
};
// Main routing component
const MyRouteFile = () => {
  return (
    <Provider store={store}>
      <Routes>
        <Route path="/sign-up" element={<SignUp />} />
        <Route path="/login" element={<Login />} />

        {/* Admin & Delegated Plant Admin Routes */}
        <Route
          path="/admin-dashboard"
          element={
            <ProtectedRoute requiredRole="admin" allowPlantAdmin>
              <Layout>
                <Dashboard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/supplierlist"
          element={
            <ProtectedRoute requiredRole="admin" allowPlantAdmin>
              <Layout>
                <SupplierList />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/registersupplier"
          element={
            <ProtectedRoute requiredRole="admin">
              <Layout>
                <RegisterSupplier />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/allbookedappointments"
          element={
            <ProtectedRoute requiredRole="admin">
              <Layout>
                <AdminBookedAppointments />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/configuration"
          element={
            <ProtectedRoute requiredRole="admin">
              <Layout>
                <Configuration />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/calendar"
          element={
            <ProtectedRoute requiredRole="admin" allowPlantAdmin>
              <Layout>
                <CalendarSchedule />
              </Layout>
            </ProtectedRoute>
          }
        />
         <Route
          path="/overview-summary"
          element={
            <ProtectedRoute requiredRole="admin">
              <Layout>
                <OverviewSummary />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/scheduled-blocks"
          element={
            <ProtectedRoute requiredRole="admin" allowPlantAdmin>
              <Layout>
                <ScheduledAndBlocks />
              </Layout>
            </ProtectedRoute>
          }
        />

        {/* Supplier Routes */}
        <Route
          path="/supplier-dashboard"
          element={
            <ProtectedRoute requiredRole="supplier">
              <SupplierLayout>
                <SupplierDashboard />
              </SupplierLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/bookedappointments"
          element={
            <ProtectedRoute requiredRole="supplier">
              <SupplierLayout>
                <BookedAppointments />
              </SupplierLayout>
            </ProtectedRoute>
          }
        />

        {/* Default route for authenticated users */}
        <Route
          path="/"
          element={
            <ProtectedRoute requiredRole={"admin"} >
              <Navigate to="/admin-dashboard" />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Provider>
  );
};

export default MyRouteFile;
