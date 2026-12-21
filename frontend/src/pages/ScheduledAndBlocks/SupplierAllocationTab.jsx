import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import toast from "react-hot-toast";
import {
  FaCheckDouble,
  FaExchangeAlt,
  FaKey,
  FaSearch,
  FaTimes,
  FaUnlink,
  FaUserCheck,
  FaUserPlus,
  FaUsers,
  FaUserShield,
  FaUserTimes,
} from "react-icons/fa";
import SupplierPasswordModal from "../../components/SupplierPasswordModal";

const SupplierAllocationTab = ({ authHeaders, refreshKey = 0 }) => {
  const [stats, setStats] = useState({
    totalSuppliers: 0,
    assignedSuppliers: 0,
    unassignedSuppliers: 0,
    totalPlantAdmins: 0,
    activeAdmins: 0,
  });
  const [suppliers, setSuppliers] = useState([]);
  const [plantAdmins, setPlantAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedAdminId, setSelectedAdminId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | unassigned | assigned | selected-admin
  const [selectedSupplierIds, setSelectedSupplierIds] = useState([]);

  const [confirmModal, setConfirmModal] = useState(null); // { mode: 'assign' | 'unassign', targetIds: [...] }
  const [submitting, setSubmitting] = useState(false);
  const [passwordModal, setPasswordModal] = useState({
    isOpen: false,
    mode: "reset",
    supplier: null,
  });

  const fetchAllocationData = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/allocations`, {
        headers: authHeaders,
      });
      setStats(
        res.data?.stats || {
          totalSuppliers: 0,
          assignedSuppliers: 0,
          unassignedSuppliers: 0,
          totalPlantAdmins: 0,
          activeAdmins: 0,
        }
      );
      const nextSuppliers = Array.isArray(res.data?.suppliers) ? res.data.suppliers : [];
      const nextAdmins = Array.isArray(res.data?.plantAdmins) ? res.data.plantAdmins : [];
      setSuppliers(nextSuppliers);
      setPlantAdmins(nextAdmins);

      // Clean out any selected supplier IDs that no longer exist
      const validIds = new Set(nextSuppliers.map((s) => s._id));
      setSelectedSupplierIds((prev) => prev.filter((id) => validIds.has(id)));
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load supplier allocation data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllocationData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const activePlantAdmins = useMemo(
    () => plantAdmins.filter((a) => a.status === "Active"),
    [plantAdmins]
  );

  const selectedAdminObj = useMemo(
    () => activePlantAdmins.find((a) => a._id === selectedAdminId) || null,
    [activePlantAdmins, selectedAdminId]
  );

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (statusFilter === "unassigned" && s.allocationStatus !== "Unassigned") return false;
      if (statusFilter === "assigned" && s.allocationStatus !== "Assigned") return false;
      if (statusFilter === "selected-admin") {
        if (!selectedAdminId || s.assignedAdmin?._id !== selectedAdminId) return false;
      }

      if (!q) return true;
      return (
        (s.supplierCode || "").toLowerCase().includes(q) ||
        (s._id || "").toLowerCase().includes(q) ||
        (s.name || "").toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q)
      );
    });
  }, [suppliers, searchQuery, statusFilter, selectedAdminId]);

  const filteredIds = useMemo(
    () => filteredSuppliers.map((s) => s._id),
    [filteredSuppliers]
  );

  const allFilteredSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedSupplierIds.includes(id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedSupplierIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedSupplierIds((prev) => [...new Set([...prev, ...filteredIds])]);
    }
  };

  const toggleOneSupplier = (id) => {
    setSelectedSupplierIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openAssignConfirmation = (targetIds = selectedSupplierIds) => {
    if (!selectedAdminObj) {
      toast.error("Please select an Active Plant Admin first.");
      return;
    }
    if (!targetIds || targetIds.length === 0) {
      toast.error("Please select at least one supplier.");
      return;
    }
    setConfirmModal({ mode: "assign", targetIds });
  };

  const openUnassignConfirmation = (targetIds = selectedSupplierIds) => {
    const assignedTargets = (targetIds || []).filter((id) => {
      const sup = suppliers.find((s) => s._id === id);
      return sup && sup.allocationStatus === "Assigned";
    });
    if (assignedTargets.length === 0) {
      toast.error("Please select at least one assigned supplier to unassign.");
      return;
    }
    setConfirmModal({ mode: "unassign", targetIds: assignedTargets });
  };

  const handleConfirmAllocationAction = async () => {
    if (!confirmModal) return;
    setSubmitting(true);
    try {
      if (confirmModal.mode === "assign") {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/allocations/assign`,
          {
            adminId: selectedAdminObj._id,
            supplierIds: confirmModal.targetIds,
          },
          { headers: authHeaders }
        );
        toast.success(res.data?.message || "Suppliers assigned successfully");
      } else {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/allocations/unassign`,
          { supplierIds: confirmModal.targetIds },
          { headers: authHeaders }
        );
        toast.success(res.data?.message || "Suppliers unassigned successfully");
      }
      setConfirmModal(null);
      setSelectedSupplierIds([]);
      await fetchAllocationData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Allocation action failed");
    } finally {
      setSubmitting(false);
    }
  };

  const summaryCards = [
    {
      label: "Total Suppliers",
      value: stats.totalSuppliers,
      icon: FaUsers,
      accent: "bg-primary-50 text-primary-700 border-primary-200",
    },
    {
      label: "Assigned Suppliers",
      value: stats.assignedSuppliers,
      icon: FaUserCheck,
      accent: "bg-green-50 text-green-700 border-green-200",
    },
    {
      label: "Unassigned Suppliers",
      value: stats.unassignedSuppliers,
      icon: FaUserTimes,
      accent: "bg-amber-50 text-amber-700 border-amber-200",
    },
    {
      label: "Total Plant Admins",
      value: stats.totalPlantAdmins,
      icon: FaUserShield,
      accent: "bg-gray-50 text-gray-800 border-gray-200",
    },
    {
      label: "Active Admins",
      value: stats.activeAdmins,
      icon: FaCheckDouble,
      accent: "bg-green-50 text-green-700 border-green-200",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Dashboard Statistics (5 Summary Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-xl border p-4 shadow-sm flex items-center justify-between ${card.accent}`}
            >
              <div>
                <p className="text-xs font-semibold opacity-80">{card.label}</p>
                <p className="text-2xl font-bold mt-1">{card.value}</p>
              </div>
              <Icon className="text-2xl opacity-75" />
            </div>
          );
        })}
      </div>

      {/* Select Plant Admin Card */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex-1 flex flex-col gap-1.5">
          <label className="text-xs font-bold text-gray-700">
            Select Plant Admin for Allocation / Reassignment
          </label>
          <select
            className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
            value={selectedAdminId}
            onChange={(e) => setSelectedAdminId(e.target.value)}
          >
            <option value="">-- Select Active Plant Admin --</option>
            {activePlantAdmins.map((adm) => (
              <option key={adm._id} value={adm._id}>
                {adm.admin_name} — {adm.plant_dock_name} ({adm.assignedSuppliersCount ?? 0} assigned)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setPasswordModal({ isOpen: true, mode: "create", supplier: null })
            }
            className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-white hover:bg-primary-50 text-primary-700 border border-primary-300 shadow-sm flex items-center gap-2"
          >
            <FaUserPlus /> Create Supplier
          </button>
          <button
            type="button"
            disabled={!selectedAdminObj || selectedSupplierIds.length === 0}
            onClick={() => openAssignConfirmation(selectedSupplierIds)}
            className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white shadow-sm disabled:opacity-50 flex items-center gap-2"
          >
            <FaExchangeAlt /> Assign / Transfer Selected ({selectedSupplierIds.length})
          </button>
          <button
            type="button"
            disabled={selectedSupplierIds.length === 0}
            onClick={() => openUnassignConfirmation(selectedSupplierIds)}
            className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 disabled:opacity-50 flex items-center gap-2"
          >
            <FaUnlink /> Unassign
          </button>
        </div>
      </div>

      {/* Table + Filters Card */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-5 flex flex-col gap-4">
        {/* Search & Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="relative flex-1 max-w-md">
            <FaSearch className="absolute left-3 top-3 text-gray-400 text-xs" />
            <input
              type="text"
              placeholder="Search by Supplier ID, Company Name or Email..."
              className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-xs bg-gray-50 focus:bg-white focus:outline-none focus:border-primary-600"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "All" },
              { id: "unassigned", label: "Unassigned" },
              { id: "assigned", label: "Assigned" },
              { id: "selected-admin", label: "Selected Admin" },
            ].map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    active
                      ? "bg-primary-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}

            <label className="ml-1 flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
                className="accent-primary-600"
              />
              Select All
            </label>

            {selectedSupplierIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSupplierIds([])}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center gap-1"
              >
                <FaTimes /> Clear Selection
              </button>
            )}
          </div>
        </div>

        {/* Supplier Allocation Table */}
        {loading ? (
          <div className="py-10 text-center text-sm text-gray-500">
            Loading suppliers and allocations...
          </div>
        ) : error ? (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        ) : filteredSuppliers.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-lg">
            No suppliers match the current search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <th className="py-2.5 px-3">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="accent-primary-600"
                    />
                  </th>
                  <th className="py-2.5 px-3">Supplier ID</th>
                  <th className="py-2.5 px-3">Company / Supplier Name</th>
                  <th className="py-2.5 px-3">Contact Person</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Assigned Admin</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliers.map((sup) => {
                  const checked = selectedSupplierIds.includes(sup._id);
                  const isAssigned = sup.allocationStatus === "Assigned";
                  return (
                    <tr
                      key={sup._id}
                      className={`border-b border-gray-100 hover:bg-gray-50 ${
                        checked ? "bg-primary-50" : ""
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOneSupplier(sup._id)}
                          className="accent-primary-600"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-gray-700 whitespace-nowrap">
                        {sup.supplierCode}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">{sup.name}</td>
                      <td className="py-2.5 px-3 text-gray-700">{sup.contactPerson || "-"}</td>
                      <td className="py-2.5 px-3 text-gray-600">{sup.email}</td>
                      <td className="py-2.5 px-3 text-gray-600">{sup.phoneNo || "-"}</td>
                      <td className="py-2.5 px-3">
                        {sup.assignedAdmin ? (
                          <div>
                            <span className="font-semibold text-gray-900">
                              {sup.assignedAdmin.admin_name}
                            </span>
                            <div className="text-[11px] text-gray-500">
                              {sup.assignedAdmin.plant_dock_name}
                              {sup.assignedAdmin.status === "Inactive" && (
                                <span className="ml-1 text-red-600 font-semibold">(Inactive)</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-400 italic">Not Assigned</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            isAssigned
                              ? "bg-green-100 text-green-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {sup.allocationStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!selectedAdminObj}
                            title={
                              selectedAdminObj
                                ? `${isAssigned ? "Transfer" : "Assign"} to ${selectedAdminObj.admin_name}`
                                : "Select a Plant Admin above first"
                            }
                            onClick={() => openAssignConfirmation([sup._id])}
                            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 disabled:opacity-40"
                          >
                            {isAssigned ? "Transfer" : "Assign"}
                          </button>
                          <button
                            type="button"
                            title={sup.hasPassword ? "Reset Login Password" : "Set Login Password"}
                            onClick={() =>
                              setPasswordModal({
                                isOpen: true,
                                mode: "reset",
                                supplier: sup,
                              })
                            }
                            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 flex items-center gap-1"
                          >
                            <FaKey size={10} /> Password
                          </button>
                          {isAssigned && (
                            <button
                              type="button"
                              onClick={() => openUnassignConfirmation([sup._id])}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100"
                            >
                              Unassign
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md flex flex-col gap-4">
            <h3 className="text-lg font-bold text-gray-900">
              {confirmModal.mode === "assign"
                ? "Confirm Supplier Allocation / Transfer"
                : "Confirm Unassign Suppliers"}
            </h3>
            {confirmModal.mode === "assign" && selectedAdminObj ? (
              <p className="text-sm text-gray-600">
                Allocate <strong>{confirmModal.targetIds.length}</strong> selected supplier(s) to{" "}
                <strong>{selectedAdminObj.admin_name}</strong> ({selectedAdminObj.plant_dock_name}
                )? Any existing assignments for selected suppliers will be transferred and preserved in allocation history.
              </p>
            ) : (
              <p className="text-sm text-gray-600">
                Unassign <strong>{confirmModal.targetIds.length}</strong> selected supplier(s) from their current Plant Admin(s)? Allocation history will be preserved.
              </p>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-lg text-sm bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmAllocationAction}
                className={`px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50 ${
                  confirmModal.mode === "assign"
                    ? "bg-primary-600 hover:bg-primary-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {submitting
                  ? "Processing..."
                  : confirmModal.mode === "assign"
                  ? "Confirm Allocation"
                  : "Confirm Unassign"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Creation & Password Management Modal */}
      <SupplierPasswordModal
        isOpen={passwordModal.isOpen}
        mode={passwordModal.mode}
        supplier={passwordModal.supplier}
        activePlantAdmins={activePlantAdmins}
        authHeaders={authHeaders}
        onClose={() =>
          setPasswordModal({ isOpen: false, mode: "reset", supplier: null })
        }
        onSuccess={fetchAllocationData}
      />
    </div>
  );
};

SupplierAllocationTab.propTypes = {
  authHeaders: PropTypes.object.isRequired,
  refreshKey: PropTypes.number,
};

export default SupplierAllocationTab;
