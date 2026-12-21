import React from "react";
import Container from "../../components/container";
import FileUpload from "../../components/drag-drop-file";
import FileGrid from "../../components/file-grid";

export const RegisterSupplier = () => {
  return (
    <Container>
      <div className="py-8">
        <h1 className="text-2xl font-bold mb-4">Register Supplier</h1>
        <p className="mb-6 text-gray-600">Please upload a CSV or Excel file to register suppliers.</p>
        <FileUpload />
        {/* <FileGrid></FileGrid> */}
      </div>
    </Container>
  );
};
