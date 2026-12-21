import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import PropTypes from "prop-types";
// Sample data for the PDF - This should ideally be passed as props
const suppliers = [
  {
    supplierName: "Supplier A",
    notes: "Sample note",
    startDate: "2023-10-01",
    startTime: "10:00 AM",
    endTime: "11:00 AM",
    noOfItems: 10,
    status: "Confirmed",
  },
  {
    supplierName: "Supplier B",
    notes: "Another note",
    startDate: "2023-10-02",
    startTime: "12:00 PM",
    endTime: "01:00 PM",
    noOfItems: 5,
    status: "Pending",
  },
  {
    supplierName: "Supplier C",
    notes: "Some notes here",
    startDate: "2023-10-03",
    startTime: "02:00 PM",
    endTime: "03:00 PM",
    noOfItems: 8,
    status: "Cancelled",
  },
  // Add more supplier data as needed
];

// Define styles for the PDF
const styles = StyleSheet.create({
  wrapper: {
    padding: 20,
    fontFamily: "Helvetica",
  },
  topSection: {
    display: "flex",
    flexDirection: "row",
    marginBottom: 20,
  },
  card: {
    flex: 1,
    backgroundColor: "#f8f8f8",
    borderRadius: 8,
    border: "1px solid #ddd",
    padding: 10,
    marginRight: 10,
    justifyContent: "center", // Center vertically
    alignItems: "center", // Center horizontally
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 5,
  },
  cardContent: {
    fontSize: 14,
    color: "#555",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    marginTop: 20,
  },
  row: {
    flexDirection: "row",
    borderBottom: "1px solid #ddd",
  },
  th: {
    fontSize: 12,
    padding: 12,
    textAlign: "center",
    backgroundColor: "#f4f4f4",
    flex: 1,
    fontWeight: "bold",
  },
  td: {
    fontSize: 10,
    padding: 12,
    textAlign: "center",
    flex: 1,
  },
  pointer: {
    width: 10, // Increase the size for better visibility
    height: 10,
    borderRadius: 10, // Half of width/height for a perfect circle
    backgroundColor: "blue", // Set a contrasting color like blue
    // border: '1 solid black', // Add a border to make it stand out
  },
  pointerContainer: {
    flexDirection: "row",
    justifyContent: "start",
    alignItems: "center",
    marginTop: 20, // Add some space from the top
    gap: 10,
  },
});

const formatDate = (dateString) => {
  const date = new Date(dateString);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0"); // Months are 0-indexed
  const year = date.getFullYear();
  return `${day}-${month}-${year}`; // Format as dd-mm-yyyy
};
// Create the PDF document
const SupplierReportPDF = ({
  data,
  selectDate,
  slotBookedCount = 0,
  noShowCount = 0,
  completedCount = 0,
}) => (
  <Document>
    <Page size="A3" style={styles.wrapper}>
      {/* Top section with two card-like views */}
      <View style={styles.topSection}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Total Requests</Text>
          <Text style={styles.cardContent}>{slotBookedCount}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Completed Requests</Text>
          <Text style={styles.cardContent}>{completedCount}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No Show Requests</Text>
          <Text style={styles.cardContent}>{noShowCount}</Text>
        </View>
      </View>

      {/* Table section */}
      <View style={styles.container}>
        <Text style={{ fontSize: 18, marginBottom: 10 }}>Supplier Report</Text>

        {/* This will render a small circle as the pointer */}
        <View style={styles.pointerContainer}>
          {/* Render Late (Red Circle + Text) */}
          <View style={[styles.pointer, { backgroundColor: "red" }]} />
          <Text style={styles.text}>Late</Text>

          {/* Render On time (Yellow Circle + Text) */}
          <View style={[styles.pointer, { backgroundColor: "#DAA520" }]} />
          <Text style={styles.text}>Early</Text>
          

          {/* Render Early (Green Circle + Text) */}
          <View style={[styles.pointer, { backgroundColor: "green" }]} />
          <Text style={styles.text}>On time</Text>
        </View>
        <View style={styles.table}>
          {/* Table Header */}
          <View style={styles.row}>
            <Text style={styles.th}>Supplier Name</Text>
            <Text style={styles.th}>Dock Type</Text>
            {/* <Text style={styles.th}>Notes</Text> */}
            <Text style={styles.th}>Start Date</Text>
            <Text style={styles.th}>Start Time</Text>
            <Text style={styles.th}>Actual Start Time</Text>
            <Text style={styles.th}>diff. Start Time(in mins)</Text>
            <Text style={styles.th}>End Time</Text>
            <Text style={styles.th}>Actual End Time</Text>
            <Text style={styles.th}>diff. End Time(in mins)</Text>
            <Text style={styles.th}>No. of Items</Text>
            <Text style={styles.th}>Status</Text>
          </View>
          {/* Table Rows */}
          {data?.map((supplier, index) => (
            <View style={styles.row} key={index}>
              <Text style={styles.td}>{supplier.supplierName}</Text>
              <Text style={styles.td}>{supplier.doc_type}</Text>
              {/* <Text style={styles.td}>{supplier.supplierDescription}</Text> */}
              <Text style={styles.td}>{formatDate(supplier.startDate)}</Text>
              <Text style={styles.td}>{supplier.startTime}</Text>
              <Text style={styles.td}>{supplier.actualStartTime}</Text>
              <Text
                style={[
                  styles.td,
                  {
                    color:
                      supplier.startToActualStartDiff > 0 ? "red" : "green",
                  },
                ]}
              >
                {supplier.startToActualStartDiff}
              </Text>

              <Text style={styles.td}>{supplier.endTime}</Text>
              <Text style={styles.td}>{supplier.actualEndTime}</Text>
              <Text style={[
                  styles.td,
                  {
                    color:
                      supplier.endToActualEndDiff === 0 ? "green" :supplier.endToActualEndDiff > 0 ? "red" :"#DAA520", 
                  },
                ]}>{supplier.endToActualEndDiff} </Text>
              <Text style={styles.td}>
                {supplier.hasOwnProperty("bin") && supplier["bin"]>0
                  ? `${supplier["bin"]} bin`
                  : `${supplier["pallet"]} pallet`}
              </Text>
              <Text style={styles.td}>{supplier.status}</Text>
            </View>
          ))}
        </View>
      </View>
    </Page>
  </Document>
);

SupplierReportPDF.propTypes = {
  data: PropTypes.arrayOf(
    PropTypes.shape({
      supplierName: PropTypes.string.isRequired,
      doc_type: PropTypes.string.isRequired,
      notes: PropTypes.string.isRequired,
      startDate: PropTypes.string.isRequired,
      startTime: PropTypes.string.isRequired,
      endTime: PropTypes.string.isRequired,
      actualStartTime: PropTypes.string.isRequired,
      actualEndTime: PropTypes.string.isRequired,
      endToActualEndDiff: PropTypes.string.isRequired,
      startToActualStartDiff: PropTypes.string.isRequired,
      noOfItems: PropTypes.number.isRequired,
      status: PropTypes.string.isRequired,
    })
  ).isRequired,
  selectDate: PropTypes.string,
  slotBookedCount: PropTypes.number,
  noShowCount: PropTypes.number,
  completedCount: PropTypes.number,
};

export default SupplierReportPDF;
