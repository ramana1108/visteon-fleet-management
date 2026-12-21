import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { IoMdTime } from "react-icons/io";
import { MdEdit, MdOutlineDateRange } from "react-icons/md";
import { FaBoxOpen, FaDownload, FaEye, FaFilePdf, FaRedo, FaTruck } from "react-icons/fa";
import { GrStatusInfo } from "react-icons/gr";
import moment from "moment";
import axios from "axios";
import toast from "react-hot-toast";
import { openOrDownloadDCReportPdf } from "../utils/utils";

const STATUS_OPTIONS = [
  {
    status: "Shipment In Transit",
    textClass: "text-blue-700",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-600",
  },
  {
    status: "Gate Entry In Progress",
    textClass: "text-orange-700",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    dotClass: "bg-orange-600",
  },
  {
    status: "GRN Completed",
    textClass: "text-green-700",
    badgeClass: "bg-green-50 text-green-700 border-green-200",
    dotClass: "bg-green-600",
  },
  {
    status: "No Show",
    textClass: "text-red-700",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    dotClass: "bg-red-600",
  },
];

const getStatusStyle = (statusVal) =>
  STATUS_OPTIONS.find((opt) => opt.status === statusVal) || STATUS_OPTIONS[0];

const Card = ({
  handleFetchBookedSlotDetails = () => {},
  slotId,
  date,
  startTime,
  supplierName,
  supplierDescription,
  numbers,
  startDate,
  cardStatus,
  supplierType,
  endTime,
  actStartTime,
  vehicleNumber = null,
  vehicleType = null,
  vehicleMode = null,
  dcReport = null,
}) => {
  const userRole = (localStorage.getItem("user_type") || "").toLowerCase();
  const canEdit = userRole === "admin" || userRole === "plant_admin";

  const [status, setStatus] = useState(cardStatus || "Shipment In Transit");
  const [savingStatus, setSavingStatus] = useState(false);

  const [reportInfo, setReportInfo] = useState(dcReport);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);

  const [currentCount, setCurrentCount] = useState(numbers ?? 0);
  const [isEditingCount, setIsEditingCount] = useState(false);
  const [countInput, setCountInput] = useState(String(numbers ?? ""));
  const [savingCount, setSavingCount] = useState(false);

  const [currentVehicle, setCurrentVehicle] = useState(vehicleNumber || "");
  const [isEditingVehicle, setIsEditingVehicle] = useState(false);
  const [vehicleInput, setVehicleInput] = useState(vehicleNumber || "");
  const [savingVehicle, setSavingVehicle] = useState(false);

  useEffect(() => {
    setStatus(cardStatus || "Shipment In Transit");
  }, [cardStatus]);

  useEffect(() => {
    setReportInfo(dcReport);
  }, [dcReport]);

  useEffect(() => {
    setCurrentCount(numbers ?? 0);
    if (!isEditingCount) {
      setCountInput(String(numbers ?? ""));
    }
  }, [numbers, isEditingCount]);

  useEffect(() => {
    setCurrentVehicle(vehicleNumber || "");
    if (!isEditingVehicle) {
      setVehicleInput(vehicleNumber || "");
    }
  }, [vehicleNumber, isEditingVehicle]);

  const handleApiError = (error, fallbackMessage) => {
    const errMsg = error.response?.data?.message || fallbackMessage;
    if (error.response?.status === 400 && /token/i.test(errMsg)) {
      toast.error("Session expired. Please log in again.");
      window.location.href = "/login";
      return;
    }
    toast.error(errMsg);
  };

  const handleUpdateSupplierStatus = async (nextStatus) => {
    if (!canEdit) return;
    const previousStatus = status;
    setStatus(nextStatus);
    setSavingStatus(true);

    let updatedPayload = {
      startDate,
      startTime,
      endTime,
      status: nextStatus,
    };

    if (nextStatus === "Gate Entry In Progress") {
      updatedPayload = {
        ...updatedPayload,
        actualStartTime: moment().format("h:mm A"),
      };
    }

    if (nextStatus === "GRN Completed") {
      const actualEndTime = moment().format("h:mm A");
      const resolvedStart =
        actStartTime &&
        actStartTime !== "false" &&
        actStartTime !== "" &&
        actStartTime !== false
          ? actStartTime
          : moment().format("h:mm A");
      updatedPayload = {
        ...updatedPayload,
        actualEndTime,
        actualStartTime: resolvedStart,
      };
    }

    try {
      const token = localStorage.getItem("accessToken");
      const response = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/update/book-slot`,
        updatedPayload,
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { slotId },
        }
      );
      const updated = response?.data?.updatedSlot;
      if (updated?.status) {
        setStatus(updated.status);
      }
      if (response?.data?.dcReport) {
        const rep = response.data.dcReport;
        setReportInfo(rep);
        const supSt = String(rep.supplierDelivery?.status || "").toLowerCase();
        const paSt = String(rep.plantAdminDelivery?.status || "").toLowerCase();
        const supOk = supSt === "sent";
        const paOk = paSt === "sent" || paSt === "skipped";
        if (rep.pdfStatus !== "PDF Ready") {
          toast.error(rep.pdfError || "DC Completion Report PDF generation failed.");
        } else if (supOk && paOk) {
          toast.success(`GRN Completed · DC Report ${rep.grnNumber} generated & emailed.`);
        } else {
          toast.success(`Status updated to ${nextStatus} · DC Report ${rep.grnNumber} ready.`);
          if (!supOk || !paOk) {
            toast.error(
              rep.emailFailureReason ||
                "DC Report email delivery failed. Click Resend Report to retry."
            );
          }
        }
      } else {
        toast.success(`Status updated to ${nextStatus}`);
      }
      handleFetchBookedSlotDetails();
    } catch (error) {
      setStatus(previousStatus);
      handleApiError(error, "Failed to update shipment status.");
    } finally {
      setSavingStatus(false);
    }
  };

  const handlePdfAction = async (e, download = false) => {
    e.stopPropagation();
    setPdfBusy(true);
    try {
      const token = localStorage.getItem("accessToken");
      await openOrDownloadDCReportPdf(slotId, import.meta.env.VITE_API_URL, token, {
        download,
        fileName: reportInfo?.pdfFileName || `DC_Report_${slotId}.pdf`,
      });
      // Refresh report metadata in case PDF was recovered/generated on demand
      const metaRes = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/dc-reports/${encodeURIComponent(slotId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (metaRes?.data?.dcReport) {
        setReportInfo(metaRes.data.dcReport);
      }
      handleFetchBookedSlotDetails();
    } catch (err) {
      toast.error(err.message || "Failed to load DC Completion Report.");
    } finally {
      setPdfBusy(false);
    }
  };

  const handleResendDCReport = async (e) => {
    e.stopPropagation();
    setResendingEmail(true);
    try {
      const token = localStorage.getItem("accessToken");
      const supSt = String(reportInfo?.supplierDelivery?.status || "").toLowerCase();
      const paSt = String(reportInfo?.plantAdminDelivery?.status || "").toLowerCase();
      const hasPartialFailure =
        (supSt === "sent" && paSt !== "sent" && paSt !== "skipped") ||
        ((paSt === "sent" || paSt === "skipped") && supSt !== "sent");
      const target = hasPartialFailure ? "failed" : "all";

      const response = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/dc-reports/${encodeURIComponent(slotId)}/resend`,
        { target },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response?.data?.dcReport) {
        setReportInfo(response.data.dcReport);
      }
      if (response?.data?.status === "success") {
        toast.success(response.data?.message || "DC Completion Report resent successfully.");
      } else {
        toast.error(response.data?.message || "Email delivery failed; check failure details.");
      }
      handleFetchBookedSlotDetails();
    } catch (error) {
      handleApiError(error, "Failed to resend DC Completion Report.");
    } finally {
      setResendingEmail(false);
    }
  };

  const renderDeliveryPill = (label, track) => {
    if (!track) return null;
    const st = String(track.status || "Pending").toLowerCase();
    const cls =
      st === "sent"
        ? "bg-green-100 text-green-700"
        : st === "failed"
        ? "bg-red-100 text-red-700"
        : st === "skipped"
        ? "bg-amber-100 text-amber-800"
        : "bg-gray-100 text-gray-600";
    const statusText =
      st === "sent"
        ? "Sent"
        : st === "failed"
        ? "Failed"
        : st === "skipped"
        ? "No Admin"
        : "Pending";
    return (
      <span
        title={track.error || track.recipientEmail || ""}
        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${cls}`}
      >
        {label}: {statusText}
      </span>
    );
  };

  const renderPdfStatusBadge = () => {
    if (savingStatus || pdfBusy || reportInfo?.pdfStatus === "Generating") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
          Generating
        </span>
      );
    }
    if (reportInfo?.pdfStatus === "PDF Ready") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-100 text-green-700">
          PDF Ready
        </span>
      );
    }
    if (reportInfo?.pdfStatus === "PDF Generation Failed") {
      return (
        <span
          title={reportInfo.pdfError || ""}
          className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700"
        >
          PDF Generation Failed
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-600">
        Pending
      </span>
    );
  };

  const handleSaveCount = async (e) => {
    e.stopPropagation();
    const parsed = Number(countInput);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      toast.error("Please enter a valid positive whole number.");
      return;
    }

    setSavingCount(true);
    try {
      const token = localStorage.getItem("accessToken");
      const countField = supplierType === "bin" ? "bin" : "pallet";
      const response = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/update/book-slot`,
        {
          startDate,
          startTime,
          endTime,
          supplierType,
          count: parsed,
          [countField]: parsed,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { slotId },
        }
      );
      const updated = response?.data?.updatedSlot;
      const savedVal = updated ? updated[countField] ?? parsed : parsed;
      setCurrentCount(savedVal);
      setIsEditingCount(false);
      toast.success(
        `${supplierType === "bin" ? "Bin" : "Pallet"} count updated successfully.`
      );
      handleFetchBookedSlotDetails();
    } catch (error) {
      handleApiError(error, "Failed to update count.");
    } finally {
      setSavingCount(false);
    }
  };

  const handleSaveVehicle = async (e) => {
    e.stopPropagation();
    const cleaned = String(vehicleInput || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");
    if (!/^[A-Z0-9-]{4,15}$/.test(cleaned)) {
      toast.error(
        "Please enter a valid vehicle registration number (4-15 alphanumeric characters)."
      );
      return;
    }

    setSavingVehicle(true);
    try {
      const token = localStorage.getItem("accessToken");
      const response = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/update/book-slot`,
        {
          startDate,
          startTime,
          endTime,
          vehicleNumber: cleaned,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          params: { slotId },
        }
      );
      const updated = response?.data?.updatedSlot;
      setCurrentVehicle(updated?.vehicleNumber || cleaned);
      setVehicleInput(updated?.vehicleNumber || cleaned);
      setIsEditingVehicle(false);
      toast.success("Vehicle number updated successfully.");
      handleFetchBookedSlotDetails();
    } catch (error) {
      handleApiError(error, "Failed to update vehicle number.");
    } finally {
      setSavingVehicle(false);
    }
  };

  const isDelayed = () => {
    const now = moment();
    const slotDate = moment(date, "DD.MM.YYYY");
    const slotTime = moment(startTime, "h:mm A");
    const slotEndTime = moment(endTime, "h:mm A");
    const combinedSlotDateTime = moment(
      slotDate.format("YYYY-MM-DD") + " " + slotTime.format("HH:mm")
    );
    const combinedSlotDateEndTime = moment(
      slotDate.format("YYYY-MM-DD") + " " + slotEndTime.format("HH:mm")
    );

    if (now.isAfter(combinedSlotDateTime) && status === "Shipment In Transit") {
      return {
        status: true,
        color: "border-red-500",
        statusColor: "bg-red-200",
        statusText: "text-red-800",
      };
    }

    if (
      now.isAfter(combinedSlotDateEndTime) &&
      status?.toLowerCase() === "gate entry in progress"
    ) {
      return {
        status: true,
        color: "border-yellow-500",
        statusColor: "bg-yellow-200",
        statusText: "text-yellow-800",
      };
    }

    return {
      status: false,
      color: "",
      statusColor: "",
      statusText: "",
    };
  };

  const statusStyle = getStatusStyle(status);

  return (
    <div className="p-2">
      <div
        className={`px-6 py-3 bg-gradient-to-br from-white to-gray-50 rounded-xl border ${
          isDelayed().status ? isDelayed().color : "border-gray-200"
        } max-w-sm mx-auto`}
      >
        {/* Supplier Name and Description */}
        <div className="mb-2">
          <h1 className="text-lg font-bold text-gray-900">{supplierName}</h1>
          <p className="text-sm text-gray-500 mt-1 leading-relaxed">
            {supplierDescription}
          </p>
        </div>

        {/* Date and Time Info */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center">
            <div className="p-2 bg-orange-100 rounded-full">
              <MdOutlineDateRange size={24} className="text-orange-500" />
            </div>
            <span className="text-lg font-medium ml-3 text-gray-800">
              {date}
            </span>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 ${statusStyle.badgeClass}`}
          >
            <span className={`w-2 h-2 rounded-full ${statusStyle.dotClass}`} />
            {status}
          </span>
        </div>

        <div className="flex items-center gap-2 pb-3">
          <IoMdTime size={24} className="text-blue-500" />
          <span className="text-sm font-medium ml-3 text-gray-800">
            {startTime} - {endTime}
          </span>
        </div>

        {/* Bins / Pallets Info */}
        <div className="flex items-center justify-between text-gray-800 border-t border-gray-200 py-3 gap-2">
          <div className="flex items-center flex-1 min-w-0">
            <div className="p-2 bg-green-100 rounded-full flex-shrink-0">
              <FaBoxOpen size={20} className="text-green-500" />
            </div>

            {isEditingCount ? (
              <div
                className="flex items-center gap-1.5 ml-3 flex-1"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-xs font-semibold text-gray-600">
                  {supplierType === "bin" ? "Bin:" : "Pallet:"}
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  aria-label="Edit pallet or bin count"
                  className="w-20 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:border-primary-600"
                  value={countInput}
                  onChange={(e) => setCountInput(e.target.value)}
                />
                <button
                  type="button"
                  disabled={savingCount}
                  onClick={handleSaveCount}
                  className="px-2 py-1 text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded disabled:opacity-50"
                >
                  {savingCount ? "..." : "Save"}
                </button>
                <button
                  type="button"
                  disabled={savingCount}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsEditingCount(false);
                    setCountInput(String(currentCount));
                  }}
                  className="px-2 py-1 text-xs font-semibold bg-gray-200 hover:bg-gray-300 text-gray-700 rounded"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <span className="text-base font-semibold ml-3 truncate">
                {supplierType === "bin"
                  ? `Bin : ${currentCount}`
                  : `Pallet : ${currentCount}`}
              </span>
            )}
          </div>

          {canEdit && !isEditingCount && (
            <button
              type="button"
              title={`Edit ${supplierType === "bin" ? "Bin" : "Pallet"} Count`}
              aria-label={`Edit ${supplierType === "bin" ? "Bin" : "Pallet"} Count`}
              onClick={(e) => {
                e.stopPropagation();
                setCountInput(String(currentCount));
                setIsEditingCount(true);
              }}
              className="p-1.5 rounded text-gray-600 hover:text-primary-600 hover:bg-primary-50 transition"
            >
              <MdEdit size={18} />
            </button>
          )}
        </div>

        {/* Vehicle Number */}
        {(currentVehicle || canEdit) && (
          <div className="flex items-center justify-between text-gray-800 border-t border-gray-200 py-3 gap-2">
            <div className="flex items-center flex-1 min-w-0">
              <div className="p-2 bg-green-100 rounded-full flex-shrink-0">
                <FaTruck size={18} className="text-green-600" />
              </div>

              {isEditingVehicle ? (
                <div
                  className="flex items-center gap-1.5 ml-3 flex-1 flex-wrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    placeholder="e.g. TN01AB1234"
                    aria-label="Edit vehicle registration number"
                    className="w-28 px-2 py-1 text-sm border border-gray-300 rounded uppercase focus:outline-none focus:border-primary-600"
                    value={vehicleInput}
                    onChange={(e) => setVehicleInput(e.target.value.toUpperCase())}
                  />
                  <button
                    type="button"
                    disabled={savingVehicle}
                    onClick={handleSaveVehicle}
                    className="px-2 py-1 text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded disabled:opacity-50"
                  >
                    {savingVehicle ? "..." : "Save"}
                  </button>
                  <button
                    type="button"
                    disabled={savingVehicle}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsEditingVehicle(false);
                      setVehicleInput(currentVehicle);
                    }}
                    className="px-2 py-1 text-xs font-semibold bg-gray-200 hover:bg-gray-300 text-gray-700 rounded"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <span className="text-base font-semibold ml-3 truncate">
                  {currentVehicle || "Not Set"}
                </span>
              )}
            </div>

            {canEdit && !isEditingVehicle && (
              <button
                type="button"
                title="Edit Vehicle Number"
                aria-label="Edit Vehicle Number"
                onClick={(e) => {
                  e.stopPropagation();
                  setVehicleInput(currentVehicle);
                  setIsEditingVehicle(true);
                }}
                className="p-1.5 rounded text-gray-600 hover:text-primary-600 hover:bg-primary-50 transition"
              >
                <MdEdit size={18} />
              </button>
            )}
          </div>
        )}

        {/* Vehicle Type */}
        {vehicleType && (
          <div className="flex items-center justify-between text-gray-800 border-t border-gray-200 py-3">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-full"></div>
              <span className="text-base font-semibold ml-3">{vehicleType}</span>
            </div>
          </div>
        )}

        {/* Vehicle Mode */}
        {vehicleMode && (
          <div className="flex items-center justify-between text-gray-800 border-t border-gray-200 py-3">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-full"></div>
              <span className="text-base font-semibold ml-3">{vehicleMode}</span>
            </div>
          </div>
        )}

        {/* Shipment Status Info & Dropdown */}
        <div className="flex items-center justify-between text-gray-800 border-t border-gray-200 pt-3 pb-1 gap-2">
          <div className="flex items-center flex-1 min-w-0">
            <div className="p-2 bg-green-100 rounded-full flex-shrink-0">
              <GrStatusInfo size={20} className="text-green-500" />
            </div>

            {canEdit ? (
              <select
                aria-label="Shipment Status"
                disabled={savingStatus}
                value={status}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => handleUpdateSupplierStatus(e.target.value)}
                className={`ml-3 flex-1 px-2.5 py-1.5 text-sm font-semibold border rounded-md bg-white focus:outline-none focus:border-primary-600 ${statusStyle.textClass}`}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option
                    key={option.status}
                    value={option.status}
                    className={option.textClass}
                  >
                    {option.status}
                  </option>
                ))}
              </select>
            ) : (
              <span
                className={`text-sm font-semibold ml-3 px-2.5 py-1 rounded-md border ${statusStyle.badgeClass}`}
              >
                {status}
              </span>
            )}
          </div>
        </div>

        {/* DC Completion Report Section (when GRN Completed) */}
        {status === "GRN Completed" && (
          <div className="border-t border-gray-200 pt-3 mt-2 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                <FaFilePdf className="text-primary-600" />
                <span>DC Completion Report</span>
                {reportInfo?.grnNumber && (
                  <span className="text-[11px] font-medium text-gray-500">
                    ({reportInfo.grnNumber})
                  </span>
                )}
              </div>
              {renderPdfStatusBadge()}
            </div>

            {reportInfo && (
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {renderDeliveryPill("Supplier Email", reportInfo.supplierDelivery)}
                  {renderDeliveryPill("Plant Admin Email", reportInfo.plantAdminDelivery)}
                </div>
                {reportInfo.emailFailureReason && (
                  <p className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">
                    {reportInfo.emailFailureReason}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={pdfBusy}
                onClick={(e) => handlePdfAction(e, false)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 flex items-center gap-1 disabled:opacity-50"
              >
                <FaEye size={11} /> View DC PDF
              </button>
              <button
                type="button"
                disabled={pdfBusy}
                onClick={(e) => handlePdfAction(e, true)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white flex items-center gap-1 disabled:opacity-50"
              >
                <FaDownload size={11} /> Download
              </button>
              {canEdit && (
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={handleResendDCReport}
                  className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 flex items-center gap-1 disabled:opacity-50"
                >
                  <FaRedo size={10} /> {resendingEmail ? "Sending..." : "Resend Report"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Show message if the status is delayed */}
        {isDelayed().status && (
          <div
            className={`mt-3 p-2 text-xs font-medium ${isDelayed().statusColor} ${
              isDelayed().statusText
            } rounded-md`}
          >
            <p>You haven&apos;t changed the status yet.</p>
          </div>
        )}
      </div>
    </div>
  );
};

Card.propTypes = {
  handleFetchBookedSlotDetails: PropTypes.func,
  slotId: PropTypes.string.isRequired,
  date: PropTypes.string,
  startTime: PropTypes.string,
  supplierName: PropTypes.string,
  supplierDescription: PropTypes.string,
  numbers: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  startDate: PropTypes.string,
  cardStatus: PropTypes.string,
  supplierType: PropTypes.string,
  endTime: PropTypes.string,
  actStartTime: PropTypes.oneOfType([PropTypes.string, PropTypes.bool]),
  vehicleNumber: PropTypes.string,
  vehicleType: PropTypes.string,
  vehicleMode: PropTypes.string,
  dcReport: PropTypes.object,
};

export default Card;
