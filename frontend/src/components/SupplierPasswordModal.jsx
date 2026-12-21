import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import axios from "axios";
import toast from "react-hot-toast";
import { FaEye, FaEyeSlash, FaKey, FaUserPlus } from "react-icons/fa";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SupplierPasswordModal = ({
  isOpen,
  mode = "reset", // "create" | "reset"
  supplier = null,
  activePlantAdmins = [],
  authHeaders,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNo, setPhoneNo] = useState("");
  const [region, setRegion] = useState("");
  const [assignToAdminId, setAssignToAdminId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName("");
      setEmail("");
      setPhoneNo("");
      setRegion("");
      setAssignToAdminId("");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      setFormError("");
    }
  }, [isOpen, mode, supplier]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (mode === "create") {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanName || !cleanEmail) {
        setFormError("Supplier Name and Email Address are required.");
        return;
      }
      if (!EMAIL_REGEX.test(cleanEmail)) {
        setFormError("Please enter a valid Email Address.");
        return;
      }
    }

    if (!password || !confirmPassword) {
      setFormError("Password and Confirm Password are required.");
      return;
    }

    if (password.length < 6) {
      setFormError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setFormError("Password and Confirm Password do not match.");
      return;
    }

    setSaving(true);
    try {
      if (mode === "create") {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/suppliers`,
          {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phoneNo: phoneNo.trim(),
            region: region.trim(),
            password,
            confirm_password: confirmPassword,
            assignToAdminId: assignToAdminId || null,
          },
          { headers: authHeaders }
        );
        toast.success(
          res.data?.message || "Supplier created and login password configured successfully."
        );
      } else {
        if (!supplier?._id) {
          setFormError("Invalid supplier selected.");
          setSaving(false);
          return;
        }
        const res = await axios.patch(
          `${import.meta.env.VITE_API_URL}/api/suppliers/${supplier._id}/password`,
          {
            password,
            confirm_password: confirmPassword,
          },
          { headers: authHeaders }
        );
        toast.success(res.data?.message || "Supplier login password updated successfully.");
      }

      setPassword("");
      setConfirmPassword("");
      if (onSuccess) await onSuccess();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to save supplier password.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md flex flex-col gap-4"
      >
        <div className="flex items-center justify-between border-b border-gray-200 pb-3">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            {mode === "create" ? (
              <>
                <FaUserPlus className="text-primary-600" /> Create Supplier &amp; Password
              </>
            ) : (
              <>
                <FaKey className="text-primary-600" />{" "}
                {supplier?.hasPassword ? "Update / Reset Password" : "Set Supplier Password"}
              </>
            )}
          </h3>
        </div>

        {mode === "reset" && supplier && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs flex flex-col gap-1">
            <div>
              <span className="text-gray-500">Supplier: </span>
              <span className="font-semibold text-gray-900">{supplier.name}</span>
            </div>
            <div>
              <span className="text-gray-500">Login Username (Email): </span>
              <span className="font-semibold text-gray-900">{supplier.email}</span>
            </div>
          </div>
        )}

        {mode === "create" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-xs font-semibold text-gray-700">
                Supplier Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. ABC Logistics"
                className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-xs font-semibold text-gray-700">
                Registered Email (Login Username) <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                placeholder="supplier@company.com"
                className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-700">Phone Number</label>
              <input
                type="tel"
                placeholder="e.g. 9876543210"
                className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                value={phoneNo}
                onChange={(e) => setPhoneNo(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-gray-700">Region</label>
              <input
                type="text"
                placeholder="e.g. Chennai"
                className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              />
            </div>

            {activePlantAdmins.length > 0 && (
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label className="text-xs font-semibold text-gray-700">
                  Allocate to Plant Admin (Optional)
                </label>
                <select
                  className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                  value={assignToAdminId}
                  onChange={(e) => setAssignToAdminId(e.target.value)}
                >
                  <option value="">-- Leave Unassigned --</option>
                  {activePlantAdmins.map((adm) => (
                    <option key={adm._id} value={adm._id}>
                      {adm.admin_name} — {adm.plant_dock_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Password Field */}
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-gray-700">
            {mode === "create" ? "Login Password" : "New Login Password"}{" "}
            <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Minimum 6 characters"
              autoComplete="new-password"
              className="w-full p-2.5 pr-10 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-2.5 text-gray-500 hover:text-gray-700 p-0.5"
            >
              {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
            </button>
          </div>
        </div>

        {/* Confirm Password Field */}
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-gray-700">
            Confirm Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showConfirmPassword ? "text" : "password"}
              placeholder="Re-enter password"
              autoComplete="new-password"
              className="w-full p-2.5 pr-10 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              className="absolute right-2.5 top-2.5 text-gray-500 hover:text-gray-700 p-0.5"
            >
              {showConfirmPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
            </button>
          </div>
        </div>

        {formError && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
            {formError}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm bg-gray-100 hover:bg-gray-200 text-gray-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : mode === "create"
              ? "Create Supplier"
              : "Save Password"}
          </button>
        </div>
      </form>
    </div>
  );
};

SupplierPasswordModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  mode: PropTypes.oneOf(["create", "reset"]),
  supplier: PropTypes.object,
  activePlantAdmins: PropTypes.array,
  authHeaders: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
  onSuccess: PropTypes.func,
};

export default SupplierPasswordModal;
