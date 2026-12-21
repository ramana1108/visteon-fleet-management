import React from "react";

const DynamicInputField = ({
  fields,
  onInputChange,
  onAddField,
  onToggleEnable,
  onRemoveField,
  disabled,
  label = "Enter Docktype Name",
}) => {
  const isValidFieldsArray = Array.isArray(fields);

  // Check if all fields are filled
  const isAddButtonDisabled =
    !isValidFieldsArray ||
    fields.some((field) => {
      const name = typeof field?.name === "string" ? field.name : "";
      const startTime = field?.startTime ?? "";
      const endTime = field?.endTime ?? "";
      return (
        name.trim() === "" ||
        startTime === "" ||
        endTime === "" ||
        isNaN(startTime) ||
        isNaN(endTime) ||
        Number(startTime) < 0 ||
        Number(startTime) > 23 ||
        Number(endTime) < 0 ||
        Number(endTime) > 23
      );
    });

  const handleTimeKeyDown = (e, currentValue) => {
    const allowedKeys = [
      "Backspace",
      "Tab",
      "ArrowLeft",
      "ArrowRight",
      "Delete",
      "Enter",
    ];
  
    if (allowedKeys.includes(e.key)) {
      return; // Allow navigation keys and essential actions
    }
  
    if (e.key >= "0" && e.key <= "9") {
      const nextValue = (currentValue ?? "") + e.key;
  
      // Block input if the next value is invalid
      if (Number(nextValue) < 0 || Number(nextValue) > 23) {
        e.preventDefault();
      }
      return;
    }
  
    e.preventDefault(); // Block other keys
  };
  

  return (
    <div className="flex flex-col w-full gap-12">
      {/* Header Section */}
      <div className="flex items-center gap-11"  >
        <label className="text-gray-700 font-bold text-2xl">
          {label}
        </label>
        {/* Add Button */}
        <button
          className="bg-orange-600 hover:bg-orange-500 text-white py-2 px-4 rounded-lg text-sm lg:text-base"
          onClick={onAddField}
          disabled={isAddButtonDisabled || disabled } // Disable button if any field is empty
        >
          Add Field
        </button>
      </div>

      {/* Dynamic fields list */}
      <div className="flex flex-col gap-4">
        {!isValidFieldsArray ? (
          <div className="text-red-600 text-sm">
            Unable to display dock types: expected an array but received{" "}
            {fields === null ? "null" : typeof fields}.
          </div>
        ) : fields.length === 0 ? (
          <div className="text-gray-500 text-sm">
            No dock/document types configured yet. Click Edit and Add Field to add one.
          </div>
        ) : (
          fields.map((field, index) => (
            <div key={index} className="flex items-center gap-4">
              <input
                type="text"
                className={`p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base ${field?.error ? 'border-2 border-red-600' : ''}`}
                value={field?.name ?? ""}
                onChange={(e) => onInputChange(e, index, "name")}
                disabled={!field?.isEnable || disabled}
              />

              <input
                type="text"
                className={`p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base ${field?.error ? 'border-2 border-red-600' : ''}`}
                value={field?.startTime ?? ""}
                onChange={(e) => onInputChange(e, index, "startTime")}
                onKeyDown={(e) => handleTimeKeyDown(e, field?.startTime ?? "")}
                disabled={!field?.isEnable || disabled}
                placeholder="Enter Start Time"
              />
              <input
                type="text"
                className={`p-3 bg-gray-200 text-gray-700 rounded-lg text-sm lg:text-base ${field?.error ? 'border-2 border-red-600' : ''}`}
                value={field?.endTime ?? ""}
                onChange={(e) => onInputChange(e, index, "endTime")}
                onKeyDown={(e) => handleTimeKeyDown(e, field?.endTime ?? "")}
                disabled={!field?.isEnable || disabled}
                placeholder="Enter End Time"
              />

              <button
                className={`p-2 rounded-lg text-sm ${field?.isEnable ? 'bg-red-600' : 'bg-orange-400'} text-white`}
                disabled={disabled}
                onClick={() => onToggleEnable(index)}
              >
                {field?.isEnable ? "Disable" : "Enable"}
              </button>
              {onRemoveField && (
                <button
                  className="p-2 rounded-lg text-sm bg-gray-600 hover:bg-gray-500 text-white disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => onRemoveField(index)}
                >
                  Remove
                </button>
              )}
              {/* Show error message */}
              {field?.error && (
                <div className="text-red-600 text-sm mt-1">This name already exists</div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default DynamicInputField;
