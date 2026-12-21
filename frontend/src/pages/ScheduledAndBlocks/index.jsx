import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import moment from "moment";
import toast from "react-hot-toast";
import {
  FaBan,
  FaCalendarAlt,
  FaClock,
  FaEdit,
  FaKey,
  FaSearch,
  FaTrash,
  FaUserPlus,
  FaUserShield,
} from "react-icons/fa";
import {
  parseConfigurationResponse,
  parseTimeLabelToMinutes,
  to24HourInputString,
} from "../../utils/utils";
import NewAdminTab from "./NewAdminTab";
import SupplierAllocationTab from "./SupplierAllocationTab";
import SupplierPasswordModal from "../../components/SupplierPasswordModal";

const ALL_TABS = [
  { id: "supplier-windows", label: "Supplier Windows" },
  { id: "supplier-allocation", label: "Supplier Allocation" },
  { id: "new-admin", label: "New Admin" },
  { id: "block-time", label: "Block Time" },
];

const WEEK_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const BLOCK_REASON_OPTIONS = [
  "Maintenance",
  "Holiday",
  "Emergency",
  "Operational Issue",
  "Other",
];

const ScheduledAndBlocks = () => {
  const token = localStorage.getItem("accessToken");
  const userRole = (localStorage.getItem("user_type") || "admin").toLowerCase();
  const isPlantAdmin = userRole === "plant_admin";
  const plantDockName = localStorage.getItem("plant_dock_name") || "";
  const visibleTabs = useMemo(
    () =>
      isPlantAdmin
        ? ALL_TABS.filter((t) => t.id === "supplier-windows" || t.id === "block-time")
        : ALL_TABS,
    [isPlantAdmin]
  );

  const [activeTab, setActiveTab] = useState("supplier-windows");
  const [allocationRefreshKey, setAllocationRefreshKey] = useState(0);

  // Shared configuration data (warehouses, docks)
  const [warehouses, setWarehouses] = useState([]);
  const [docOptions, setDocOptions] = useState([]);
  const [globalTimeSlot, setGlobalTimeSlot] = useState(30);

  // ---------------- Supplier Windows State ----------------
  const [suppliers, setSuppliers] = useState([]);
  const [suppliersLoading, setSuppliersLoading] = useState(true);
  const [suppliersError, setSuppliersError] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");

  const [winEnabled, setWinEnabled] = useState(true);
  const [winStartTime, setWinStartTime] = useState("");
  const [winEndTime, setWinEndTime] = useState("");
  const [winSlotDuration, setWinSlotDuration] = useState("");
  const [winAllowedDays, setWinAllowedDays] = useState(WEEK_DAYS);
  const [savingWindow, setSavingWindow] = useState(false);
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [passwordModal, setPasswordModal] = useState({
    isOpen: false,
    mode: "reset",
    supplier: null,
  });

  // ---------------- Block Time State ----------------
  const [blockedPeriods, setBlockedPeriods] = useState([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [blocksError, setBlocksError] = useState("");

  const [blockReason, setBlockReason] = useState("Maintenance");
  const [blockCustomReason, setBlockCustomReason] = useState("");
  const [blockSupplierScope, setBlockSupplierScope] = useState("all");
  const [blockSupplierId, setBlockSupplierId] = useState("");
  const [blockDate, setBlockDate] = useState(moment().format("YYYY-MM-DD"));
  const [blockDockScope, setBlockDockScope] = useState("all");
  const [blockWarehouse, setBlockWarehouse] = useState("");
  const [blockDocType, setBlockDocType] = useState("");
  const [blockStartTime, setBlockStartTime] = useState("10:00");
  const [blockEndTime, setBlockEndTime] = useState("12:00");
  const [blockStatus, setBlockStatus] = useState("Active");
  const [blockDescription, setBlockDescription] = useState("");
  const [editingBlockId, setEditingBlockId] = useState(null);
  const [savingBlock, setSavingBlock] = useState(false);
  const [blockFormError, setBlockFormError] = useState("");
  const [conflictWarning, setConflictWarning] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Right-side Block Time filters (draft + applied on Filter click)
  const [draftDateFilter, setDraftDateFilter] = useState("");
  const [draftSearchReason, setDraftSearchReason] = useState("");
  const [appliedDateFilter, setAppliedDateFilter] = useState("");
  const [appliedSearchReason, setAppliedSearchReason] = useState("");

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}` }),
    [token]
  );

  const loadSupplierIntoForm = (sup) => {
    if (!sup) return;
    setSelectedSupplierId(sup._id);
    const bw = sup.bookingWindow || {};
    setWinEnabled(bw.isEnabled ?? true);
    setWinStartTime(bw.startTime ? to24HourInputString(bw.startTime) : "");
    setWinEndTime(bw.endTime ? to24HourInputString(bw.endTime) : "");
    setWinSlotDuration(
      bw.slotDuration !== null && bw.slotDuration !== undefined ? String(bw.slotDuration) : ""
    );
    setWinAllowedDays(
      Array.isArray(bw.allowedDays) && bw.allowedDays.length > 0 ? bw.allowedDays : WEEK_DAYS
    );
  };

  const fetchSuppliers = async (preserveSelectionId = null) => {
    setSuppliersLoading(true);
    setSuppliersError("");
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/suppliers`, {
        headers: authHeaders,
        params: { page: 1, limit: 1000 },
      });
      const list = Array.isArray(response?.data?.suppliers) ? response.data.suppliers : [];
      setSuppliers(list);

      const targetId = preserveSelectionId || selectedSupplierId;
      const target = list.find((s) => s._id === targetId) || list[0] || null;
      if (target) {
        loadSupplierIntoForm(target);
      }
    } catch (error) {
      console.error("Error fetching suppliers:", error);
      setSuppliersError("Failed to fetch suppliers.");
      if (error.response?.status === 400) {
        toast.error("Session expired. Please log in again.");
        window.location.href = "/login";
      }
    } finally {
      setSuppliersLoading(false);
    }
  };

  const fetchConfig = async () => {
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/get/configuration`, {
        headers: authHeaders,
      });
      const parsed = parseConfigurationResponse(response);
      if (parsed.ok) {
        setWarehouses(parsed.enabledWarehouses);
        setDocOptions(parsed.docTypes);
        setGlobalTimeSlot(Number(parsed.configData?.time_slot) || 30);
      }
    } catch (error) {
      console.error("Error fetching configuration:", error);
    }
  };

  const fetchBlockedPeriods = async (dateFilter = appliedDateFilter, searchFilter = appliedSearchReason) => {
    setBlocksLoading(true);
    setBlocksError("");
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/blocked-slots`, {
        headers: authHeaders,
        params: {
          ...(dateFilter ? { date: dateFilter } : {}),
          ...(searchFilter ? { search: searchFilter } : {}),
        },
      });
      if (response?.data) {
        setBlockedPeriods(
          Array.isArray(response.data.blockedSlots) ? response.data.blockedSlots : []
        );
      }
    } catch (error) {
      console.error("Error fetching blocked periods:", error);
      setBlocksError("Failed to fetch blocked periods.");
    } finally {
      setBlocksLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
    fetchConfig();
    fetchBlockedPeriods("", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        (s.name || "").toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q) ||
        (s.region || "").toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s._id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  const toggleDay = (day) => {
    setWinAllowedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSaveSupplierWindow = async () => {
    if (!selectedSupplier) {
      toast.error("Please select a supplier first.");
      return;
    }

    if ((winStartTime && !winEndTime) || (!winStartTime && winEndTime)) {
      toast.error("Provide both Permitted Start Time and End Time, or leave both blank for full dock hours.");
      return;
    }

    if (winStartTime && winEndTime) {
      const startMin = parseTimeLabelToMinutes(winStartTime);
      const endMin = parseTimeLabelToMinutes(winEndTime);
      if (startMin === null || endMin === null || startMin >= endMin) {
        toast.error("Permitted Start Time must be earlier than Permitted End Time.");
        return;
      }
    }

    if (winSlotDuration !== "") {
      const num = Number(winSlotDuration);
      if (Number.isNaN(num) || num < 5) {
        toast.error("Slot duration must be between 5 and 60 minutes (or leave blank / > 60 for global step).");
        return;
      }
    }

    setSavingWindow(true);
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/suppliers/${selectedSupplier._id}/booking-window`,
        {
          isEnabled: winEnabled,
          startTime: winStartTime,
          endTime: winEndTime,
          slotDuration: winSlotDuration === "" ? null : Number(winSlotDuration),
          allowedDays: winAllowedDays,
        },
        { headers: authHeaders }
      );
      toast.success(res.data?.message || "Supplier configuration saved");
      await fetchSuppliers(selectedSupplier._id);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to save supplier configuration");
    } finally {
      setSavingWindow(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!selectedSupplier) return;
    setSavingWindow(true);
    try {
      const res = await axios.patch(
        `${import.meta.env.VITE_API_URL}/api/suppliers/${selectedSupplier._id}/revoke-booking`,
        {},
        { headers: authHeaders }
      );
      toast.success(res.data?.message || "Booking permission revoked");
      setRevokeModalOpen(false);
      await fetchSuppliers(selectedSupplier._id);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to revoke booking permission");
    } finally {
      setSavingWindow(false);
    }
  };

  // ---------------- Block Time Helpers ----------------
  const availableDocksForSelection = useMemo(() => {
    if (!Array.isArray(warehouses) || warehouses.length === 0) {
      return docOptions.map((d) => ({ ...d, warehouseName: d.warehouse || "" }));
    }
    const targetWarehouses = blockWarehouse
      ? warehouses.filter((w) => w.name === blockWarehouse)
      : warehouses;
    return targetWarehouses.flatMap((w) =>
      (w.documents || []).map((d) => ({ ...d, warehouseName: w.name }))
    );
  }, [warehouses, blockWarehouse, docOptions]);

  const resetBlockForm = () => {
    setEditingBlockId(null);
    setBlockReason("Maintenance");
    setBlockCustomReason("");
    setBlockSupplierScope("all");
    setBlockSupplierId("");
    setBlockDate(moment().format("YYYY-MM-DD"));
    setBlockDockScope("all");
    setBlockWarehouse("");
    setBlockDocType("");
    setBlockStartTime("10:00");
    setBlockEndTime("12:00");
    setBlockStatus("Active");
    setBlockDescription("");
    setBlockFormError("");
    setConflictWarning(null);
  };

  const handleSubmitBlock = async (confirmWithExistingBookings = false) => {
    setBlockFormError("");
    if (!blockReason) {
      setBlockFormError("Block Reason is required.");
      return;
    }
    if (!blockDate) {
      setBlockFormError("Block Date is required.");
      return;
    }
    if (!blockStartTime || !blockEndTime) {
      setBlockFormError("Start Time and End Time are required.");
      return;
    }
    const startMin = parseTimeLabelToMinutes(blockStartTime);
    const rawEndMin = parseTimeLabelToMinutes(blockEndTime);
    const endMin = rawEndMin === 0 && startMin !== null && startMin >= 0 ? 1440 : rawEndMin;
    if (startMin === null || endMin === null || startMin >= endMin) {
      setBlockFormError("Start Time must be earlier than End Time.");
      return;
    }
    if (blockSupplierScope === "individual" && !blockSupplierId) {
      setBlockFormError("Please select an individual supplier.");
      return;
    }
    if (blockDockScope === "individual" && !blockDocType) {
      setBlockFormError("Please select an individual dock.");
      return;
    }

    const payload = {
      scope: blockSupplierScope === "individual" ? "supplier" : "global",
      supplierScope: blockSupplierScope === "individual" ? "specific" : "all",
      supplierId: blockSupplierScope === "individual" ? blockSupplierId : null,
      warehouse: blockWarehouse || null,
      dockScope: blockDockScope === "individual" ? "specific" : "all",
      doc_type: blockDockScope === "individual" ? blockDocType : null,
      blockDate,
      startTime: blockStartTime,
      endTime: blockEndTime,
      status: blockStatus,
      reasonCategory: blockReason,
      customReason: blockReason === "Other" ? blockCustomReason.trim() : "",
      description: blockDescription.trim(),
      confirmWithExistingBookings,
    };

    setSavingBlock(true);
    try {
      if (editingBlockId) {
        await axios.put(
          `${import.meta.env.VITE_API_URL}/api/blocked-slots/${editingBlockId}`,
          payload,
          { headers: authHeaders }
        );
        toast.success("Blocked period updated successfully");
      } else {
        await axios.post(
          `${import.meta.env.VITE_API_URL}/api/blocked-slots`,
          payload,
          { headers: authHeaders }
        );
        toast.success("Blocked period created successfully");
      }
      resetBlockForm();
      fetchBlockedPeriods(appliedDateFilter, appliedSearchReason);
    } catch (error) {
      const data = error.response?.data;
      if (error.response?.status === 409 && data?.requiresResolution) {
        setConflictWarning({
          message: data.message,
          conflictingBookings: data.conflictingBookings || [],
        });
        return;
      }
      const msg = data?.message || "Failed to save blocked period.";
      setBlockFormError(msg);
      toast.error(msg);
    } finally {
      setSavingBlock(false);
    }
  };

  const handleEditBlockedPeriod = (blk) => {
    setEditingBlockId(blk._id);
    if (BLOCK_REASON_OPTIONS.includes(blk.reasonCategory)) {
      setBlockReason(blk.reasonCategory);
      setBlockCustomReason(blk.reasonCategory === "Other" && blk.reason !== "Other" ? blk.reason : "");
    } else {
      setBlockReason("Other");
      setBlockCustomReason(blk.reason || "");
    }
    setBlockSupplierScope(blk.scope === "supplier" ? "individual" : "all");
    setBlockSupplierId(blk.supplierId || "");
    setBlockDate(blk.blockDate || moment().format("YYYY-MM-DD"));
    setBlockWarehouse(blk.warehouse || "");
    setBlockDockScope(blk.doc_type ? "individual" : "all");
    setBlockDocType(blk.doc_type || "");
    setBlockStartTime(to24HourInputString(blk.startTime) || "10:00");
    setBlockEndTime(to24HourInputString(blk.endTime) || "12:00");
    setBlockStatus(blk.status || "Active");
    setBlockDescription(blk.description || "");
    setBlockFormError("");
    setConflictWarning(null);
  };

  const handleConfirmDeleteBlock = async () => {
    if (!deleteTarget?._id) return;
    try {
      await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/blocked-slots/${deleteTarget._id}`,
        { headers: authHeaders }
      );
      toast.success("Blocked period deleted");
      if (editingBlockId === deleteTarget._id) {
        resetBlockForm();
      }
      setDeleteTarget(null);
      fetchBlockedPeriods(appliedDateFilter, appliedSearchReason);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete blocked period");
    }
  };

  const handleApplyBlockFilters = () => {
    setAppliedDateFilter(draftDateFilter);
    setAppliedSearchReason(draftSearchReason);
    fetchBlockedPeriods(draftDateFilter, draftSearchReason);
  };

  const formatDaysSummary = (days) => {
    if (!Array.isArray(days) || days.length === 0) return "No days permitted";
    if (days.length === 7) return "Mon – Sun (All days)";
    return days.map((d) => d.slice(0, 3)).join(", ");
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-1 border-b border-gray-200 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-gray-900">
            Booking Schedule &amp; Block Management
          </h1>
          {isPlantAdmin && (
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-200">
              Plant Admin · {plantDockName || "Allocated Suppliers"}
            </span>
          )}
        </div>
        <p className="text-sm text-gray-500">
          Configure supplier booking windows, warehouse breaks, and operational blocks (IST · 2-hour minimum advance rule enforced).
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                isActive
                  ? "bg-primary-600 text-white shadow-sm"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SUPPLIER WINDOWS */}
      {activeTab === "supplier-windows" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Section – Supplier List */}
          <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-800">
                Suppliers ({filteredSuppliers.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setPasswordModal({ isOpen: true, mode: "create", supplier: null })
                }
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-200 hover:bg-primary-100 flex items-center gap-1.5"
              >
                <FaUserPlus /> New Supplier
              </button>
            </div>

            <div className="relative">
              <FaSearch className="absolute left-3 top-3 text-gray-400 text-sm" />
              <input
                type="text"
                placeholder="Search supplier by name, email, or region..."
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 focus:bg-white focus:outline-none focus:border-primary-600"
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
              />
            </div>

            {suppliersLoading ? (
              <div className="py-10 text-center text-sm text-gray-500">
                Loading suppliers...
              </div>
            ) : suppliersError ? (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {suppliersError}
              </div>
            ) : filteredSuppliers.length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-lg">
                No suppliers found.
              </div>
            ) : (
              <div className="flex flex-col gap-3 max-h-[520px] overflow-y-auto pr-1">
                {filteredSuppliers.map((sup) => {
                  const isSelected = sup._id === selectedSupplierId;
                  const bw = sup.bookingWindow || {};
                  const isEnabled = bw.isEnabled ?? true;
                  const hoursLabel =
                    bw.startTime && bw.endTime
                      ? `${bw.startTime} – ${bw.endTime}`
                      : "Dock Default Hours";

                  return (
                    <div
                      key={sup._id}
                      onClick={() => loadSupplierIntoForm(sup)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition flex flex-col gap-1.5 ${
                        isSelected
                          ? "border-primary-600 bg-primary-50 shadow-sm"
                          : "border-gray-200 bg-white hover:border-primary-300 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-900 text-sm">
                          {sup.name || "Unnamed Supplier"}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                            isEnabled
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {isEnabled ? "Enabled" : "Disabled"}
                        </span>
                      </div>
                      <span className="text-xs text-gray-600">{sup.email}</span>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                          <FaClock className="text-primary-500" /> {hoursLabel}
                        </span>
                        <span className="flex items-center gap-1">
                          <FaCalendarAlt className="text-primary-500" />{" "}
                          {formatDaysSummary(bw.allowedDays || WEEK_DAYS)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Section – Supplier Configuration */}
          <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl shadow-sm p-6 flex flex-col gap-5">
            {!selectedSupplier ? (
              <div className="py-16 text-center text-sm text-gray-500">
                Select a supplier from the left list to configure booking permissions and hours.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">
                      {selectedSupplier.name || "Supplier"}
                    </h2>
                    <p className="text-xs text-gray-500">{selectedSupplier.email}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() =>
                        setPasswordModal({
                          isOpen: true,
                          mode: "reset",
                          supplier: selectedSupplier,
                        })
                      }
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-primary-50 text-primary-700 border border-primary-200 hover:bg-primary-100 flex items-center gap-2"
                    >
                      <FaKey /> {selectedSupplier?.hasPassword ? "Reset Password" : "Set Password"}
                    </button>
                    <button
                      type="button"
                      disabled={!winEnabled || savingWindow}
                      onClick={() => setRevokeModalOpen(true)}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 disabled:opacity-50 flex items-center gap-2"
                    >
                      <FaBan /> Revoke Booking Permission
                    </button>
                  </div>
                </div>

                {/* Permission Toggle */}
                <div className="flex items-center justify-between p-4 rounded-xl bg-gray-50 border border-gray-200">
                  <div>
                    <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                      <FaUserShield className="text-primary-600" /> Supplier Booking Permission
                    </p>
                    <p className="text-xs text-gray-500">
                      Control whether this supplier can create new dock booking requests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWinEnabled((prev) => !prev)}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                      winEnabled
                        ? "bg-green-600 text-white"
                        : "bg-amber-500 text-white"
                    }`}
                  >
                    {winEnabled ? "Enabled" : "Disabled"}
                  </button>
                </div>

                {/* Permitted Times & Slot Duration */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-700">
                      Permitted Start Time
                    </label>
                    <input
                      type="time"
                      className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                      value={winStartTime}
                      onChange={(e) => setWinStartTime(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-700">
                      Permitted End Time
                    </label>
                    <input
                      type="time"
                      className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                      value={winEndTime}
                      onChange={(e) => setWinEndTime(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-700">
                      Slot Duration (Minutes)
                    </label>
                    <input
                      type="number"
                      min="5"
                      placeholder={`Global (${globalTimeSlot} min)`}
                      className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                      value={winSlotDuration}
                      onChange={(e) => setWinSlotDuration(e.target.value)}
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-500 -mt-3">
                  Leave both time fields blank to allow full dock operating hours. Slot duration accepts 5–60 minutes; blank or values above 60 use the global grid step ({globalTimeSlot} min).
                </p>

                {/* Permitted Booking Days */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold text-gray-700">
                    Permitted Booking Days (Monday to Sunday)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {WEEK_DAYS.map((day) => {
                      const active = winAllowedDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                            active
                              ? "bg-primary-600 border-primary-600 text-white"
                              : "bg-gray-100 border-gray-300 text-gray-700 hover:bg-gray-200"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Save Button */}
                <div className="flex justify-end pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    disabled={savingWindow}
                    onClick={handleSaveSupplierWindow}
                    className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white shadow-sm disabled:opacity-50"
                  >
                    {savingWindow ? "Saving..." : "Save Supplier Configuration"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUPPLIER ALLOCATION */}
      {activeTab === "supplier-allocation" && !isPlantAdmin && (
        <SupplierAllocationTab
          authHeaders={authHeaders}
          refreshKey={allocationRefreshKey}
        />
      )}

      {/* TAB 3: NEW ADMIN */}
      {activeTab === "new-admin" && !isPlantAdmin && (
        <NewAdminTab
          authHeaders={authHeaders}
          warehouses={warehouses}
          onAdminsChanged={() => setAllocationRefreshKey((k) => k + 1)}
        />
      )}

      {/* TAB 4: BLOCK TIME */}
      {activeTab === "block-time" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Section – Create Blocked Period */}
          <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl shadow-sm p-5 flex flex-col gap-4">
            <h2 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-3">
              {editingBlockId ? "Edit Blocked Period" : "Create Blocked Period"}
            </h2>

            <div className="flex flex-col gap-3">
              {/* 1. Block Reason */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-700">
                  Block Reason <span className="text-red-500">*</span>
                </label>
                <select
                  className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                >
                  {BLOCK_REASON_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {blockReason === "Other" && (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Custom Reason (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Specify custom reason..."
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockCustomReason}
                    onChange={(e) => setBlockCustomReason(e.target.value)}
                  />
                </div>
              )}

              {/* 2. Supplier Scope */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-700">Supplier Scope</label>
                <select
                  className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                  value={blockSupplierScope}
                  onChange={(e) => {
                    setBlockSupplierScope(e.target.value);
                    if (e.target.value === "all") setBlockSupplierId("");
                  }}
                >
                  <option value="all">
                    {isPlantAdmin ? "All Allocated Suppliers" : "All Suppliers"}
                  </option>
                  <option value="individual">Individual Supplier</option>
                </select>
              </div>

              {blockSupplierScope === "individual" && (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Select Supplier <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockSupplierId}
                    onChange={(e) => setBlockSupplierId(e.target.value)}
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 3. Block Date */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-700">
                  Block Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                />
              </div>

              {/* 4. Dock Scope (with Warehouse) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">Warehouse</label>
                  <select
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockWarehouse}
                    onChange={(e) => {
                      setBlockWarehouse(e.target.value);
                      setBlockDocType("");
                    }}
                  >
                    <option value="">All Warehouses</option>
                    {warehouses.map((w) => (
                      <option key={w.name} value={w.name}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">Dock Scope</label>
                  <select
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockDockScope}
                    onChange={(e) => {
                      setBlockDockScope(e.target.value);
                      if (e.target.value === "all") setBlockDocType("");
                    }}
                  >
                    <option value="all">All Docks (Warehouse-wide)</option>
                    <option value="individual">Individual Dock</option>
                  </select>
                </div>
              </div>

              {blockDockScope === "individual" && (
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Select Individual Dock <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockDocType}
                    onChange={(e) => setBlockDocType(e.target.value)}
                  >
                    <option value="">-- Select Dock --</option>
                    {availableDocksForSelection.map((d) => (
                      <option key={`${d.warehouseName}-${d.name}`} value={d.name}>
                        {d.warehouseName ? `${d.warehouseName} — ${d.name}` : d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 5 & 6. Start Time & End Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Start Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="time"
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockStartTime}
                    onChange={(e) => setBlockStartTime(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-700">
                    End Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="time"
                    className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                    value={blockEndTime}
                    onChange={(e) => setBlockEndTime(e.target.value)}
                  />
                </div>
              </div>

              {/* 7. Block Status */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-700">Block Status</label>
                <select
                  className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:border-primary-600"
                  value={blockStatus}
                  onChange={(e) => setBlockStatus(e.target.value)}
                >
                  <option value="Active">Active (Enforced – Blocks supplier bookings)</option>
                  <option value="Inactive">Inactive (Not Enforced)</option>
                </select>
              </div>

              {/* 8. Description / Remarks */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-gray-700">
                  Description / Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional remarks or operational notes..."
                  className="p-2.5 border border-gray-300 rounded-lg text-sm bg-white resize-none focus:outline-none focus:border-primary-600"
                  value={blockDescription}
                  onChange={(e) => setBlockDescription(e.target.value)}
                />
              </div>
            </div>

            {blockFormError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
                {blockFormError}
              </div>
            )}

            {conflictWarning && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg flex flex-col gap-2">
                <p className="text-xs font-semibold text-amber-900">
                  Warning: {conflictWarning.message}
                </p>
                <ul className="text-xs text-amber-800 list-disc pl-4">
                  {conflictWarning.conflictingBookings.map((b) => (
                    <li key={b.slotId}>
                      {b.supplierName || b.email} — {b.startTime} to {b.endTime}
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingBlock}
                    onClick={() => handleSubmitBlock(true)}
                    className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded text-xs font-semibold"
                  >
                    Create Anyway (Keep Existing Bookings)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConflictWarning(null)}
                    className="px-3 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* 9. Create Block button (full-width orange) */}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={savingBlock}
                onClick={() => handleSubmitBlock(false)}
                className="w-full py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold shadow-sm disabled:opacity-50"
              >
                {savingBlock
                  ? "Saving..."
                  : editingBlockId
                  ? "Update Blocked Period"
                  : "Create Block"}
              </button>
              {editingBlockId && (
                <button
                  type="button"
                  onClick={resetBlockForm}
                  className="w-full py-2 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </div>

          {/* Right Section – Configured Blocked Periods */}
          <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl shadow-sm p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900">
                  Configured Blocked Periods
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-100 text-primary-700">
                  {blockedPeriods.length}
                </span>
              </div>
            </div>

            {/* Date filter, Search by reason, Filter button */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                className="p-2 border border-gray-300 rounded-lg text-xs bg-white focus:outline-none focus:border-primary-600"
                value={draftDateFilter}
                onChange={(e) => setDraftDateFilter(e.target.value)}
              />
              <input
                type="text"
                placeholder="Search by reason..."
                className="flex-1 min-w-[160px] p-2 border border-gray-300 rounded-lg text-xs bg-white focus:outline-none focus:border-primary-600"
                value={draftSearchReason}
                onChange={(e) => setDraftSearchReason(e.target.value)}
              />
              <button
                type="button"
                onClick={handleApplyBlockFilters}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold"
              >
                Filter
              </button>
              {(appliedDateFilter || appliedSearchReason || draftDateFilter || draftSearchReason) && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftDateFilter("");
                    setDraftSearchReason("");
                    setAppliedDateFilter("");
                    setAppliedSearchReason("");
                    fetchBlockedPeriods("", "");
                  }}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium"
                >
                  Clear
                </button>
              )}
            </div>

            {blocksLoading ? (
              <div className="py-10 text-center text-sm text-gray-500">
                Loading configured blocked periods...
              </div>
            ) : blocksError ? (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {blocksError}
              </div>
            ) : blockedPeriods.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-lg">
                No blocked periods found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                      <th className="py-2.5 px-2">Reason</th>
                      <th className="py-2.5 px-2">Date</th>
                      <th className="py-2.5 px-2">Supplier Scope</th>
                      <th className="py-2.5 px-2">Dock Scope</th>
                      <th className="py-2.5 px-2">Start Time</th>
                      <th className="py-2.5 px-2">End Time</th>
                      <th className="py-2.5 px-2">Status</th>
                      <th className="py-2.5 px-2">Description</th>
                      <th className="py-2.5 px-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blockedPeriods.map((blk) => {
                      const isActive = (blk.status || "Active") === "Active";
                      const supplierLabel =
                        blk.scope === "global"
                          ? "All Suppliers"
                          : blk.supplierName || blk.supplierEmail;
                      const dockLabel = `${blk.warehouse || "All Warehouses"} / ${
                        blk.doc_type || "All Docks"
                      }`;

                      return (
                        <tr key={blk._id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-2.5 px-2 font-semibold text-gray-900">{blk.reason}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">{blk.blockDate}</td>
                          <td className="py-2.5 px-2">{supplierLabel}</td>
                          <td className="py-2.5 px-2">{dockLabel}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">{blk.startTime}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">{blk.endTime}</td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${
                                isActive
                                  ? "bg-green-100 text-green-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-gray-600 max-w-[150px] truncate" title={blk.description || ""}>
                            {blk.description || "-"}
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                title="Edit"
                                onClick={() => handleEditBlockedPeriod(blk)}
                                className="p-1.5 rounded bg-primary-50 text-primary-700 hover:bg-primary-100"
                              >
                                <FaEdit />
                              </button>
                              <button
                                type="button"
                                title="Delete"
                                onClick={() => setDeleteTarget(blk)}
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
        </div>
      )}

      {/* Revoke Booking Permission Confirmation Modal */}
      {revokeModalOpen && selectedSupplier && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md flex flex-col gap-4">
            <h3 className="text-lg font-bold text-gray-900">Revoke Booking Permission</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to disable booking permissions for{" "}
              <strong>{selectedSupplier.name}</strong> ({selectedSupplier.email})? They will not be able to book new slots until re-enabled.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRevokeModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm bg-gray-100 hover:bg-gray-200 text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingWindow}
                onClick={handleConfirmRevoke}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Block Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md flex flex-col gap-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Blocked Period</h3>
            <p className="text-sm text-gray-600">
              Delete the blocked period <strong>{deleteTarget.reason}</strong> on{" "}
              <strong>{deleteTarget.blockDate}</strong> ({deleteTarget.startTime} –{" "}
              {deleteTarget.endTime})?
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
                onClick={handleConfirmDeleteBlock}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Creation & Password Modal */}
      <SupplierPasswordModal
        isOpen={passwordModal.isOpen}
        mode={passwordModal.mode}
        supplier={passwordModal.supplier}
        authHeaders={authHeaders}
        onClose={() =>
          setPasswordModal({ isOpen: false, mode: "reset", supplier: null })
        }
        onSuccess={() => {
          fetchSuppliers(selectedSupplierId);
          setAllocationRefreshKey((k) => k + 1);
        }}
      />
    </div>
  );
};

export default ScheduledAndBlocks;
