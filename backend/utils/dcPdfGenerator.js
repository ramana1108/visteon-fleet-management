import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import moment from "moment-timezone";

/**
 * Generates a professional DC Completion Report PDF file and returns its Buffer.
 */
export const generateDCReportPdfBuffer = (reportData, outputFilePath = null) =>
  new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", margin: 45 });
      const chunks = [];

      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("error", reject);
      doc.on("end", () => {
        const pdfBuffer = Buffer.concat(chunks);
        if (outputFilePath) {
          fs.mkdirSync(path.dirname(outputFilePath), { recursive: true });
          fs.writeFileSync(outputFilePath, pdfBuffer);
        }
        resolve(pdfBuffer);
      });

      const accentOrange = "#F4510B";
      const darkInk = "#111827";
      const mutedInk = "#6B7280";
      const borderGray = "#E5E7EB";
      const lightBg = "#F9FAFB";

      // Header Banner
      doc.rect(45, 45, 505, 74).fill(accentOrange);
      doc
        .fillColor("#FFFFFF")
        .fontSize(20)
        .font("Helvetica-Bold")
        .text("VISTEON FLEET MANAGEMENT", 62, 60);
      doc
        .fontSize(12)
        .font("Helvetica")
        .text("DC COMPLETION & GRN VERIFICATION REPORT", 62, 86);

      // Meta summary bar
      const completionStr = moment(reportData.completionDate)
        .tz("Asia/Kolkata")
        .format("DD MMM YYYY, h:mm A [IST]");

      doc
        .rect(45, 130, 505, 52)
        .fillAndStroke(lightBg, borderGray);

      doc.fillColor(mutedInk).fontSize(9).font("Helvetica-Bold");
      doc.text("REPORT ID", 62, 140);
      doc.text("GRN NUMBER", 225, 140);
      doc.text("COMPLETION DATE", 390, 140);

      doc.fillColor(darkInk).fontSize(11).font("Helvetica-Bold");
      doc.text(reportData.reportId, 62, 155);
      doc.text(reportData.grnNumber, 225, 155);
      doc.text(completionStr, 390, 155);

      // Status Pill
      doc.rect(45, 194, 505, 30).fillAndStroke("#ECFDF5", "#A7F3D0");
      doc
        .fillColor("#047857")
        .fontSize(11)
        .font("Helvetica-Bold")
        .text("STATUS: GRN COMPLETED — DELIVERY & DOCK CLEARANCE CONFIRMED", 62, 204);

      const drawSectionHeader = (title, y) => {
        doc.fillColor(accentOrange).fontSize(12).font("Helvetica-Bold").text(title, 45, y);
        doc
          .moveTo(45, y + 17)
          .lineTo(550, y + 17)
          .lineWidth(1.5)
          .strokeColor(accentOrange)
          .stroke();
      };

      const drawKeyValueTable = (rows, startY) => {
        let y = startY;
        rows.forEach(([label, value], idx) => {
          const rowHeight = 26;
          if (idx % 2 === 0) {
            doc.rect(45, y, 505, rowHeight).fill("#FAFAFA");
          }
          doc
            .rect(45, y, 505, rowHeight)
            .lineWidth(0.5)
            .strokeColor(borderGray)
            .stroke();
          doc
            .fillColor(mutedInk)
            .fontSize(10)
            .font("Helvetica-Bold")
            .text(label, 58, y + 8, { width: 185 });
          doc
            .fillColor(darkInk)
            .fontSize(10)
            .font("Helvetica")
            .text(String(value || "-"), 255, y + 8, { width: 285 });
          y += rowHeight;
        });
        return y;
      };

      // Section 1: Supplier & Facility Information
      drawSectionHeader("1. Supplier & Plant Facility Details", 242);
      const afterSection1 = drawKeyValueTable(
        [
          ["Supplier Name", reportData.supplierName],
          ["Supplier Email", reportData.supplierEmail],
          ["Plant / Warehouse", reportData.plantName || "Unassigned"],
          ["DOC Type", reportData.docType || "-"],
          [
            "Assigned Plant Admin",
            reportData.plantAdminName
              ? `${reportData.plantAdminName}${
                  reportData.plantAdminEmail ? ` (${reportData.plantAdminEmail})` : ""
                }`
              : "Not Assigned",
          ],
        ],
        266
      );

      // Section 2: Appointment, Shipment & Vehicle Details
      const section2TitleY = afterSection1 + 20;
      drawSectionHeader("2. Appointment, Vehicle & Shipment Details", section2TitleY);
      const formattedApptDate = moment(reportData.appointmentDate, "YYYY-MM-DD").isValid()
        ? moment(reportData.appointmentDate, "YYYY-MM-DD").format("DD MMM YYYY")
        : reportData.appointmentDate;

      const itemLabel =
        reportData.itemType === "bin"
          ? `${reportData.itemCount} Bin(s)`
          : `${reportData.itemCount} Pallet(s)`;

      const afterSection2 = drawKeyValueTable(
        [
          ["Appointment ID", reportData.slotId],
          ["Appointment Date", formattedApptDate],
          ["Scheduled Time Slot", reportData.appointmentTime],
          [
            "Actual Gate In / Completion",
            [reportData.actualStartTime, reportData.actualEndTime]
              .filter(Boolean)
              .join(" -> ") || "-",
          ],
          ["Pallet / Bin Count", itemLabel],
          ["Vehicle Registration No.", reportData.vehicleNumber || "-"],
          ["Vehicle Type", reportData.vehicleType || "-"],
          ["Shipment Type", reportData.vehicleMode || "-"],
        ],
        section2TitleY + 24
      );

      // Footer confirmation note
      const footerY = Math.min(afterSection2 + 30, 745);
      doc
        .moveTo(45, footerY)
        .lineTo(550, footerY)
        .lineWidth(0.5)
        .strokeColor(borderGray)
        .stroke();
      doc
        .fillColor(mutedInk)
        .fontSize(8.5)
        .font("Helvetica")
        .text(
          "This DC Completion Report was generated automatically by Visteon Fleet Management upon GRN Completion.",
          45,
          footerY + 10,
          { align: "center", width: 505 }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });

export const buildDCCompletionEmailHtml = (reportData) => {
  const formattedDate = moment(reportData.appointmentDate, "YYYY-MM-DD").isValid()
    ? moment(reportData.appointmentDate, "YYYY-MM-DD").format("DD MMM YYYY")
    : reportData.appointmentDate;
  const completionStr = moment(reportData.completionDate)
    .tz("Asia/Kolkata")
    .format("DD MMM YYYY, h:mm A IST");

  return `
  <!DOCTYPE html>
  <html>
  <head><meta charset="UTF-8" /></head>
  <body style="font-family: Arial, sans-serif; background:#f4f5f7; padding:24px; color:#1f2937;">
    <div style="max-width:620px; margin:0 auto; background:#ffffff; border-radius:10px; overflow:hidden; border:1px solid #e5e7eb;">
      <div style="background:#F4510B; color:#ffffff; padding:20px 24px;">
        <h2 style="margin:0; font-size:20px;">DC Completion Report – ${reportData.supplierName} – ${reportData.plantName || "Plant"}</h2>
        <p style="margin:6px 0 0; font-size:13px; opacity:0.95;">GRN Completion Confirmed · Report ID: ${reportData.reportId}</p>
      </div>
      <div style="padding:24px; font-size:14px; line-height:1.6;">
        <p>Dear Team,</p>
        <p>This is to confirm that <strong>GRN has been completed</strong> for the scheduled delivery below. Please find the official <strong>DC Completion Report PDF</strong> attached to this email.</p>
        <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:13px;">
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">GRN Number</td><td style="padding:8px; border:1px solid #e5e7eb;">${reportData.grnNumber}</td></tr>
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">Supplier Name</td><td style="padding:8px; border:1px solid #e5e7eb;">${reportData.supplierName}</td></tr>
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">Plant / DOC Type</td><td style="padding:8px; border:1px solid #e5e7eb;">${reportData.plantName || "-"} / ${reportData.docType || "-"}</td></tr>
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">Appointment Date &amp; Time</td><td style="padding:8px; border:1px solid #e5e7eb;">${formattedDate} · ${reportData.appointmentTime}</td></tr>
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">Pallet / Bin Count</td><td style="padding:8px; border:1px solid #e5e7eb;">${reportData.itemCount} ${reportData.itemType === "bin" ? "Bin(s)" : "Pallet(s)"}</td></tr>
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">Vehicle / Shipment Type</td><td style="padding:8px; border:1px solid #e5e7eb;">${reportData.vehicleNumber || "-"} (${reportData.vehicleType || "-"} · ${reportData.vehicleMode || "-"})</td></tr>
          <tr><td style="padding:8px; border:1px solid #e5e7eb; background:#f9fafb; font-weight:bold;">Completion Date</td><td style="padding:8px; border:1px solid #e5e7eb;">${completionStr}</td></tr>
        </table>
        <p style="color:#4b5563; font-size:13px;">Regards,<br/>Visteon Fleet Management System</p>
      </div>
    </div>
  </body>
  </html>
  `;
};
