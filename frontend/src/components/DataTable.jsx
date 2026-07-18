import React from 'react';

const PAGE_SIZE = 8;

export default function DataTable({ data, columns, page, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(data.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = data.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <div className="rounded-3xl border border-white/70 bg-white/90 p-5 shadow-glow backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-950">Raw data preview</h3>
          <p className="text-sm text-slate-500">A paginated view of the parsed Excel rows.</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
          {data.length} row{data.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full border-separate border-spacing-0 overflow-hidden rounded-2xl">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} className="border-b border-slate-200 bg-slate-950 px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.18em] text-white">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length > 0 ? visibleRows.map((row, rowIndex) => (
              <tr key={`${startIndex}-${rowIndex}`} className={rowIndex % 2 === 0 ? 'bg-slate-50/80' : 'bg-white'}>
                {columns.map((column) => (
                  <td key={column} className="border-b border-slate-100 px-4 py-3 text-sm text-slate-700">
                    {formatCellValue(row?.[column])}
                  </td>
                ))}
              </tr>
            )) : (
              <tr>
                <td className="px-4 py-6 text-sm text-slate-500" colSpan={Math.max(columns.length, 1)}>
                  No row data to display yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Page {currentPage} of {totalPages}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

function formatCellValue(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value);
}
