import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import toast from "react-hot-toast";
import {
  FaCheckCircle,
  FaEdit,
  FaEye,
  FaPowerOff,
  FaTrash,
  FaUserPlus,
} from "react-icons/fa";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EMPTY_FORM = {
  admin_name: "",
  email: "",
  phone: "",
  username: "",
  password: "",
  confirm_password: "",
  plant_dock_name: "",
  status: "Active",
};

const NewAdminTab = ({ authHeaders, warehouses = [], onAdminsChanged }) => {
  const [plantAdmins, setPlantAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [viewModal, setViewModal] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const dockSuggestions = useMemo(() => {
    const suggestions = [];
    if (Array.isArray(warehouses)) {
      for (const wh of warehouses) {
        if (!wh?.name) continue;
        suggestions.push(wh.name);
        if (Array.isArray(wh.documents)) {
          for (const doc of wh.documents) {
            if (doc?.name) {
              suggestions.push(`${wh.name} - ${doc.name}`);
            }
          }
        }
      }
    }
    return suggestions;
  }, [warehouses]);

  const fetchPlantAdmins = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/plant-admins`, {
        headers: authHeaders,
      });
      setPlantAdmins(Array.isArray(res.data?.plantAdmins) ? res.data.plantAdmins : []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load Plant Admins.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlantAdmins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const cleanName = form.admin_name.trim();
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanUsername = form.username.trim();
    const cleanDock = form.plant_dock_name.trim();

    if (!cleanName || !cleanEmail || !cleanUsername || !cleanDock) {
      setFormError("Admin Name, Email Address, Username, and Plant / Dock Name are required.");
      return;
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFormError("Please enter a valid Email Address.");
      return;
    }

    if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
      setFormError("Username must be at least 3 characters without spaces.");
      return;
    }

    if (!editingId && (!form.password || !form.confirm_password)) {
      setFormError("Password and Confirm Password are required.");
      return;
    }

    if (form.password || form.confirm_password) {
      if (form.password.length < 6) {
        setFormError("Password must be at least 6 characters long.");
        return;
      }
      if (form.password !== form.confirm_password) {
        setFormError("Password and Confirm Password must match.");
        return;
      }
    }

    setSaving(true);
    try {
      if (editingId) {
        const payload = {
          admin_name: cleanName,
          email: cleanEmail,
          phone: form.phone.trim(),
          username: cleanUsername,
          plant_dock_name: cleanDock,
          status: form.status,
        };
        if (form.password) {
          payload.password = form.password;
          payload.confirm_password = form.confirm_password;
        }
        const res = await axios.put(
          `${import.meta.env.VITE_API_URL}/api/plant-admins/${editingId}`,
          payload,
          { headers: authHeaders }
        );
        toast.success(res.data?.message || "Plant Admin updated successfully");
      } else {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/plant-admins`,
          {
            admin_name: cleanName,
            email: cleanEmail,
            phone: form.phone.trim(),
            username: cleanUsername,
            password: form.password,
            confirm_password: form.confirm_password,
            plant_dock_name: cleanDock,
            status: form.status,
          },
          { headers: authHeaders }
        );
        toast.success(res.data?.message || "Plant Admin created successfully");
      }
      resetForm();
      await fetchPlantAdmins();
      if (onAdminsChanged) onAdminsChanged();
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to save Plant Admin.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (adm) => {
    setEditingId(adm._id);
    setForm({
      admin_name: adm.admin_name || "",
      email: adm.email || "",
      phone: adm.phone || "",
      username: adm.username || "",
      password: "",
      confirm_password: "",
      plant_dock_name: adm.plant_dock_name || "",
      status: adm.status || "Active",
    });
    setFormError("");
  };

  const handleView = async (adm) => {
    setViewLoading(true);
    setViewModal({ plantAdmin: adm, allocatedSuppliers: [] });
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/plant-admins/${adm._id}`,
        { headers: authHeaders }
      );
      setViewModal({
        plantAdmin: res.data?.plantAdmin || adm,
        allocatedSuppliers: res.data?.allocatedSuppliers || [],
      });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load Plant Admin details");
    } finally {
      setViewLoading(false);
    }
  };

  const handleToggleStatus = async (adm) => {
    try {
      const res = await axios.patch(
        `${import.meta.env.VITE_API_URL}/api/plant-admins/${adm._id}/status`,
        {},
        { headers: authHeaders }
      );
      toast.success(res.data?.message || "Status updated");
      await fetchPlantAdmins();
      if (onAdminsChanged) onAdminsChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update Plant Admin status");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      const res = await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/plant-admins/${deleteTarget._id}`,
        { headers: authHeaders }
      );
      toast.success(res.data?.message || "Plant Admin deleted");
      if (editingId === deleteTarget._id) resetForm();
      setDeleteTarget(null);
      await fetchPlantAdmins();
      if (onAdminsChanged) onAdminsChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete Plant Admin");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Create / Edit Plant Admin Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <FaUserPlus className="text-primary-600" />
              {editingId ? "Edit Plant Admin" : "Create Plant Admin"}
            </h2>
            <p className="text-xs text-gray-500">
              Create delegated Plant / Dock Admin accounts to manage allocated suppliers and operational blocks.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Admin Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Rajesh Kumar"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.admin_name}
              onChange={(e) => handleChange("admin_name", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Email Address <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              placeholder="admin.dock1@company.com"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.email}
              onChange={(e) => handleChange("email", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Phone Number (Optional)
            </label>
            <input
              type="tel"
              placeholder="e.g. 9876543210"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.phone}
              onChange={(e) => handleChange("phone", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Username <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. dock1_admin"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.username}
              onChange={(e) => handleChange("username", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Password {editingId ? "(Leave blank to keep)" : <span className="text-red-500">*</span>}
            </label>
            <input
              type="password"
              placeholder="Min 6 characters"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.password}
              onChange={(e) => handleChange("password", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Confirm Password {editingId ? "(Optional)" : <span className="text-red-500">*</span>}
            </label>
            <input
              type="password"
              placeholder="Re-enter password"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.confirm_password}
              onChange={(e) => handleChange("confirm_password", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">
              Plant / Dock Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              list="plant-dock-suggestions"
              placeholder="e.g. Plant 1 - Doc 1"
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.plant_dock_name}
              onChange={(e) => handleChange("plant_dock_name", e.target.value)}
            />
            <datalist id="plant-dock-suggestions">
              {dockSuggestions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-700">Admin Status</label>
            <select
              className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={form.status}
              onChange={(e) => handleChange("status", e.target.value)}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {formError && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
            {formError}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold shadow-sm disabled:opacity-50 flex items-center gap-2"
          >
            <FaCheckCircle />
            {saving
              ? "Saving..."
              : editingId
              ? "Update Plant Admin"
              : "Create Plant Admin"}
          </button>
        </div>
      </form>

      {/* Created Plant Admin List Table */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">Created Plant Admins</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-700">
              {plantAdmins.length}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-gray-500">
            Loading Plant Admins...
          </div>
        ) : error ? (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        ) : plantAdmins.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-lg">
            No Plant Admins created yet. Use the form above to add one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <th className="py-2.5 px-3">Admin ID</th>
                  <th className="py-2.5 px-3">Admin Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Plant / Dock</th>
                  <th className="py-2.5 px-3">Assigned Suppliers Count</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {plantAdmins.map((adm) => {
                  const isActive = adm.status === "Active";
                  return (
                    <tr key={adm._id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-2.5 px-3 font-semibold text-gray-700 whitespace-nowrap">
                        {adm.admin_id}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">
                        <div>{adm.admin_name}</div>
                        <div className="text-[11px] font-normal text-gray-500">@{adm.username}</div>
                      </td>
                      <td className="py-2.5 px-3 text-gray-700">{adm.email}</td>
                      <td className="py-2.5 px-3 text-gray-600">{adm.phone || "-"}</td>
                      <td className="py-2.5 px-3 font-medium text-gray-800">{adm.plant_dock_name}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2.5 py-0.5 rounded-full font-semibold bg-primary-50 text-primary-700 border border-primary-200">
                          {adm.assignedSuppliersCount ?? 0}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            isActive
                              ? "bg-green-100 text-green-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {adm.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            title="View Details"
                            onClick={() => handleView(adm)}
                            className="p-1.5 rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                          >
                            <FaEye />
                          </button>
                          <button
                            type="button"
                            title="Edit Admin"
                            onClick={() => handleEdit(adm)}
                            className="p-1.5 rounded bg-primary-50 text-primary-700 hover:bg-primary-100"
                          >
                            <FaEdit />
                          </button>
                          <button
                            type="button"
                            title={isActive ? "Deactivate" : "Activate"}
                            onClick={() => handleToggleStatus(adm)}
                            className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 ${
                              isActive
                                ? "bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200"
                                : "bg-green-50 text-green-700 hover:bg-green-100 border border-green-200"
                            }`}
                          >
                            <FaPowerOff /> {isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            title="Delete Admin"
                            onClick={() => setDeleteTarget(adm)}
                            className="p-1.5 rounded bg-rose-50 text-rose-600 hover:bg-rose-100"
                          >
                            <FaTrash />
                          </button>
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

      {/* View Plant Admin Modal */}
      {viewModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-lg flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {viewModal.plantAdmin.admin_name} ({viewModal.plantAdmin.admin_id})
                </h3>
                <p className="text-xs text-gray-500">
                  {viewModal.plantAdmin.plant_dock_name} · @{viewModal.plantAdmin.username}
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  viewModal.plantAdmin.status === "Active"
                    ? "bg-green-100 text-green-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {viewModal.plantAdmin.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-gray-50 p-3 rounded-lg border border-gray-200">
              <div>
                <span className="text-gray-500 block">Email</span>
                <span className="font-medium text-gray-900">{viewModal.plantAdmin.email}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Phone</span>
                <span className="font-medium text-gray-900">{viewModal.plantAdmin.phone || "-"}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="text-xs font-bold text-gray-700 uppercase">
                Allocated Suppliers ({viewModal.allocatedSuppliers.length})
              </h4>
              {viewLoading ? (
                <p className="text-xs text-gray-500 py-3">Loading allocated suppliers...</p>
              ) : viewModal.allocatedSuppliers.length === 0 ? (
                <p className="text-xs text-gray-500 py-3 border border-dashed border-gray-200 rounded text-center">
                  No suppliers allocated to this Plant Admin.
                </p>
              ) : (
                <ul className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                  {viewModal.allocatedSuppliers.map((sup) => (
                    <li
                      key={sup._id}
                      className="p-2.5 border border-gray-200 rounded-lg text-xs flex justify-between items-center"
                    >
                      <div>
                        <span className="font-semibold text-gray-900">{sup.name}</span>{" "}
                        <span className="text-gray-400">({sup.supplierCode})</span>
                        <div className="text-gray-500">{sup.email}</div>
                      </div>
                      <span className="text-gray-400">{sup.allocation_id}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setViewModal(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md flex flex-col gap-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Plant Admin</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to delete <strong>{deleteTarget.admin_name}</strong> (
              {deleteTarget.admin_id} · {deleteTarget.plant_dock_name})? Deletion is blocked if active supplier allocations or active booking records exist under this account.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-sm bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

NewAdminTab.propTypes = {
  authHeaders: PropTypes.object.isRequired,
  warehouses: PropTypes.array,
  onAdminsChanged: PropTypes.func,
};

export default NewAdminTab;
