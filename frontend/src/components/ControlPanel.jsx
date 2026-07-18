import React from 'react';

export default function ControlPanel({ columns, xAxis, yAxis, chartType, onXAxisChange, onYAxisChange, onChartTypeChange }) {
  return (
    <div className="grid gap-4 rounded-3xl border border-white/70 bg-white/80 p-5 shadow-glow backdrop-blur md:grid-cols-3">
      <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
        X-axis column
        <select
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-400"
          value={xAxis}
          onChange={(event) => onXAxisChange(event.target.value)}
        >
          {columns.map((column) => (
            <option key={column} value={column}>{column}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
        Y-axis column
        <select
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-sky-400"
          value={yAxis}
          onChange={(event) => onYAxisChange(event.target.value)}
        >
          {columns.map((column) => (
            <option key={column} value={column}>{column}</option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
        Chart style
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1">
          {['bar', 'line', 'area'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onChartTypeChange(type)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold capitalize transition ${
                chartType === type ? 'bg-slate-950 text-white shadow' : 'text-slate-600 hover:bg-white'
              }`}
            >
              {type} chart
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
