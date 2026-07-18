import React, { useRef, useState } from 'react';

export default function FileUploadZone({ onFileSelected, disabled, fileName }) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (selectedFile) => {
    if (!selectedFile) {
      return;
    }

    onFileSelected(selectedFile);
  };

  return (
    <div
      className={`rounded-3xl border-2 border-dashed p-8 transition-all duration-200 ${
        isDragging ? 'border-sky-500 bg-sky-50/80' : 'border-slate-300 bg-white/80'
      } ${disabled ? 'pointer-events-none opacity-70' : 'hover:border-sky-400 hover:bg-white'}`}
      onClick={() => inputRef.current?.click()}
      onDragEnter={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setIsDragging(false);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setIsDragging(false);
        handleFile(event.dataTransfer.files?.[0]);
      }}
      role="button"
      tabIndex={0}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />
      <div className="flex flex-col items-center justify-center gap-4 text-center">
        <div className="rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-slate-950/15">
          Drag and drop
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-950">Upload an Excel workbook</h2>
          <p className="mt-2 max-w-xl text-sm text-slate-600">
            Drop a .xlsx or .xls file here, or click to browse. The backend will parse the first sheet and return normalized rows for charting.
          </p>
        </div>
        <div className="text-sm text-slate-500">
          {fileName ? (
            <span className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">Selected: {fileName}</span>
          ) : (
            <span>No file selected yet</span>
          )}
        </div>
      </div>
    </div>
  );
}
