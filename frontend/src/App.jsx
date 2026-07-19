import React, { useEffect, useMemo, useState } from 'react';
import ControlPanel from './components/ControlPanel';
import ChartPanel from './components/ChartPanel';
import CalendarPage from './components/CalendarPage';
import DataTable from './components/DataTable';
import FileUploadZone from './components/FileUploadZone';
import { saveExcelDataToMySql, uploadExcelFile } from './services/excelApi';

export default function App() {
  const [screen, setScreen] = useState('landing');
  const [selectedFile, setSelectedFile] = useState(null);
  const [data, setData] = useState([]);
  const [columns, setColumns] = useState([]);
  const [xAxis, setXAxis] = useState('');
  const [yAxis, setYAxis] = useState('');
  const [chartType, setChartType] = useState('bar');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingToMySql, setSavingToMySql] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveSuccessDialogOpen, setSaveSuccessDialogOpen] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (data.length === 0) {
      setColumns([]);
      setXAxis('');
      setYAxis('');
      setPage(1);
      return;
    }

    const nextColumns = Object.keys(data[0] || {});
    setColumns(nextColumns);

    if (!nextColumns.includes(xAxis)) {
      setXAxis(nextColumns[0] || '');
    }

    const numericCandidate = nextColumns.find((column) => data.some((row) => isNumericLike(row?.[column])));
    if (!nextColumns.includes(yAxis) || !data.some((row) => isNumericLike(row?.[yAxis]))) {
      setYAxis(numericCandidate || nextColumns[1] || nextColumns[0] || '');
    }

    setPage(1);
  }, [data]);

  useEffect(() => {
    if (screen === 'landing') {
      setPage(1);
    }
  }, [screen]);

  const canRenderChart = useMemo(() => data.length > 0 && xAxis && yAxis, [data.length, xAxis, yAxis]);

  const handleFileSelected = async (file) => {
    if (!file) {
      return;
    }

    setSelectedFile(file);
    setLoading(true);
    setError('');
    setSuccess('');
    setSaveDialogOpen(false);
    setSaveSuccessDialogOpen(false);

    try {
      const extractedRows = await uploadExcelFile(file);
      if (!Array.isArray(extractedRows)) {
        throw new Error('The backend returned an unexpected payload.');
      }

      setData(extractedRows);
      setScreen('results');
    } catch (requestError) {
      const message = requestError?.response?.data?.message || requestError?.message || 'Failed to upload the Excel file.';
      setData([]);
      setColumns([]);
      setXAxis('');
      setYAxis('');
      setError(message);
      setSuccess('');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToMySql = async () => {
    if (data.length === 0) {
      setError('Upload and parse an Excel file before saving to MySQL.');
      return;
    }

    setSavingToMySql(true);
    setError('');
    setSuccess('');

    try {
      const result = await saveExcelDataToMySql(selectedFile?.name || 'uploaded-workbook', data);
      setSuccess(`${result?.rowsInserted || data.length} rows saved to MySQL table ${result?.table || 'excel_upload_rows'}.`);
      setSaveDialogOpen(false);
      setSaveSuccessDialogOpen(true);
    } catch (requestError) {
      const message = requestError?.response?.data?.message || requestError?.message || 'Failed to save data to MySQL.';
      setError(message);
    } finally {
      setSavingToMySql(false);
    }
  };

  const openSaveDialog = () => {
    if (data.length === 0) {
      setError('Upload and parse an Excel file before saving to MySQL.');
      return;
    }

    setError('');
    setSuccess('');
    setSaveSuccessDialogOpen(false);
    setSaveDialogOpen(true);
  };

  const closeSaveDialog = () => {
    if (savingToMySql) {
      return;
    }

    setSaveDialogOpen(false);
  };

  const closeSaveSuccessDialog = () => {
    setSaveSuccessDialogOpen(false);
  };

  const handleReset = () => {
    setSelectedFile(null);
    setData([]);
    setColumns([]);
    setXAxis('');
    setYAxis('');
    setChartType('bar');
    setLoading(false);
    setError('');
    setSuccess('');
    setSavingToMySql(false);
    setSaveDialogOpen(false);
    setSaveSuccessDialogOpen(false);
    setPage(1);
    setScreen('landing');
  };

  const derivedSummary = [
    { label: 'Rows parsed', value: data.length.toLocaleString() },
    { label: 'Columns found', value: columns.length.toLocaleString() },
    { label: 'Chart style', value: chartType.toUpperCase() },
    { label: 'Selected file', value: selectedFile?.name || 'None' }
  ];

  return (
    <main className="min-h-screen px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <AppNavbar
        screen={screen}
        loading={loading}
        rowsCount={data.length}
        columnsCount={columns.length}
        selectedFile={selectedFile}
        savingToMySql={savingToMySql}
        onSaveToMySql={openSaveDialog}
        onUploadAnother={handleReset}
        onNavigate={setScreen}
      />

      <div className="pt-6">
        {screen === 'calendar' ? (
          <CalendarPage />
        ) : screen === 'landing' ? (
          <LandingPage
            loading={loading}
            error={error}
            onUpload={handleFileSelected}
            fileName={selectedFile?.name || ''}
          />
        ) : (
          <ResultsPage
            summary={derivedSummary}
            canRenderChart={canRenderChart}
            columns={columns}
            xAxis={xAxis}
            yAxis={yAxis}
            chartType={chartType}
            onXAxisChange={setXAxis}
            onYAxisChange={setYAxis}
            onChartTypeChange={setChartType}
            data={data}
            page={page}
            onPageChange={setPage}
            loading={loading}
            error={error}
            success={success}
            selectedFile={selectedFile}
            onBack={handleReset}
            onUploadAnother={handleReset}
            onSaveToMySql={openSaveDialog}
            onConfirmSaveToMySql={handleSaveToMySql}
            onCancelSaveToMySql={closeSaveDialog}
            onCloseSaveSuccess={closeSaveSuccessDialog}
            savingToMySql={savingToMySql}
            saveDialogOpen={saveDialogOpen}
            saveSuccessDialogOpen={saveSuccessDialogOpen}
          />
        )}
      </div>
    </main>
  );
}

function AppNavbar({
  screen,
  loading,
  rowsCount,
  columnsCount,
  selectedFile,
  savingToMySql,
  onSaveToMySql,
  onUploadAnother,
  onNavigate
}) {
  const isResults = screen === 'results';
  const isCalendar = screen === 'calendar';
  const statusText = isCalendar ? 'Calendar workspace' : loading ? 'Parsing workbook' : isResults ? 'Dashboard ready' : 'Ready to upload';
  const fileName = selectedFile?.name || 'No file selected';

  return (
    <header className="sticky top-4 z-40 mx-auto w-full max-w-7xl">
      <nav className="rounded-[1.75rem] border border-white/70 bg-white/85 px-4 py-3 shadow-glow backdrop-blur-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-950 text-white shadow-lg shadow-slate-950/20">
              <WorkbookGlyph />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-slate-950 sm:text-lg">Excel Dashboard Studio</h1>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isResults ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : isCalendar ? 'bg-violet-50 text-violet-700 ring-1 ring-violet-200' : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'}`}>
                  {statusText}
                </span>
              </div>
              <p className="mt-1 truncate text-sm text-slate-500">{isCalendar ? 'Plan tasks, deadlines, reminders, and team ownership' : fileName}</p>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center lg:justify-end">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate(rowsCount > 0 ? 'results' : 'landing')}
                className={`rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${!isCalendar ? 'bg-slate-950 text-white shadow' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className={`rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${isCalendar ? 'bg-slate-950 text-white shadow' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                Calendar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <NavMetric label="Rows" value={!isCalendar && isResults ? rowsCount.toLocaleString() : '-'} />
              <NavMetric label="Columns" value={!isCalendar && isResults ? columnsCount.toLocaleString() : '-'} />
              <NavMetric label="Mode" value={isCalendar ? 'Calendar' : isResults ? 'Results' : 'Upload'} />
            </div>

            <div className="flex flex-wrap gap-2 md:justify-end">
              {isCalendar ? (
                <span className="inline-flex items-center justify-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-700">
                  <CalendarGlyph />
                  Task planner
                </span>
              ) : isResults ? (
                <>
                  <button
                    type="button"
                    onClick={onSaveToMySql}
                    disabled={savingToMySql || rowsCount === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <DatabaseGlyph />
                    {savingToMySql ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={onUploadAnother}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    <UploadGlyph />
                    New upload
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600">
                  <UploadGlyph />
                  Upload Excel
                </span>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}

function LandingPage({ loading, error, onUpload, fileName }) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-7xl items-center">
      <div className="grid w-full gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <section className="relative overflow-hidden rounded-[2.25rem] border border-white/70 bg-white/70 p-7 shadow-glow backdrop-blur md:p-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(14,165,233,0.15),_transparent_35%),radial-gradient(circle_at_bottom_left,_rgba(59,130,246,0.12),_transparent_28%)]" />
          <div className="relative">
            <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-sky-700">
              Excel dashboard studio
            </span>
            <h1 className="mt-5 max-w-3xl text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
              Upload an Excel file, then explore its charts and table in a single flow.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
              Drop in a workbook and the backend will parse the first sheet, extract the headers, and return structured data. Once the upload completes, you move automatically to the results page with interactive graphs and a data preview.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <InfoCard title="Smart parsing" description="Reads the first sheet, detects headers, and handles blank cells gracefully." />
              <InfoCard title="Interactive charts" description="Switch between bar, line, and area visualizations without re-uploading." />
            </div>

            <div className="mt-8 flex flex-wrap gap-3 text-sm text-slate-600">
              <Pill>Spring Boot 17</Pill>
              <Pill>Apache POI</Pill>
              <Pill>React + Vite</Pill>
              <Pill>Recharts</Pill>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-[2.25rem] border border-slate-900/5 bg-slate-950 p-6 text-white shadow-2xl shadow-slate-950/20 md:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm uppercase tracking-[0.24em] text-slate-400">Upload zone</p>
              <h2 className="mt-2 text-2xl font-bold">Start with your spreadsheet</h2>
            </div>
            <div className="rounded-2xl bg-white/10 px-3 py-2 text-xs font-medium text-slate-200 ring-1 ring-white/10">
              POST /api/data/upload
            </div>
          </div>

          <div className="rounded-[1.75rem] bg-white/5 p-3 ring-1 ring-white/10">
            <FileUploadZone onFileSelected={onUpload} disabled={loading} fileName={fileName} />
          </div>

          {error ? <Notice tone="error" text={error} /> : null}
          {loading ? <Notice tone="loading" text="Parsing the Excel file and preparing the dashboard..." /> : null}

          <div className="grid grid-cols-2 gap-3">
            <MiniMetric label="Parser" value="Apache POI" />
            <MiniMetric label="Frontend" value="Beautiful React UI" />
            <MiniMetric label="Response" value="JSON rows" />
            <MiniMetric label="Flow" value="Landing → Results" />
          </div>
        </section>
      </div>
    </div>
  );
}

function ResultsPage({
  summary,
  canRenderChart,
  columns,
  xAxis,
  yAxis,
  chartType,
  onXAxisChange,
  onYAxisChange,
  onChartTypeChange,
  data,
  page,
  onPageChange,
  loading,
  error,
  success,
  selectedFile,
  onBack,
  onUploadAnother,
  onSaveToMySql,
  onConfirmSaveToMySql,
  onCancelSaveToMySql,
  onCloseSaveSuccess,
  savingToMySql
  ,
  saveDialogOpen,
  saveSuccessDialogOpen
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <section className="overflow-hidden rounded-[2.25rem] border border-white/70 bg-white/70 p-6 shadow-glow backdrop-blur md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-emerald-700">
              Dashboard results
            </p>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Your file is parsed and ready for exploration.
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
              Use the controls below to pick the X-axis, Y-axis, and chart style. The graph and data table update instantly from the parsed workbook rows.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onBack}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Back to landing
            </button>
            <button
              type="button"
              onClick={onSaveToMySql}
              disabled={savingToMySql || data.length === 0}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition hover:scale-[1.01] hover:shadow-emerald-500/35 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
            >
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-white/90 shadow-[0_0_0_4px_rgba(255,255,255,0.15)]" aria-hidden="true" />
              {savingToMySql ? 'Saving to MySQL...' : 'Save to MySQL'}
            </button>
            <button
              type="button"
              onClick={onUploadAnother}
              className="rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Upload another file
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {summary.map((item) => (
            <SummaryCard key={item.label} label={item.label} value={item.value} />
          ))}
        </div>
      </section>

      {selectedFile ? (
        <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-600 shadow-sm backdrop-blur">
          Loaded file: <span className="font-semibold text-slate-900">{selectedFile.name}</span>
        </div>
      ) : null}

      {error ? <Notice tone="error" text={error} /> : null}
      {success ? <Notice tone="success" text={success} /> : null}
      {loading ? <Notice tone="loading" text="Refreshing parsed data..." /> : null}

      <ControlPanel
        columns={columns}
        xAxis={xAxis}
        yAxis={yAxis}
        chartType={chartType}
        onXAxisChange={onXAxisChange}
        onYAxisChange={onYAxisChange}
        onChartTypeChange={onChartTypeChange}
      />

      {canRenderChart ? (
        <div className="grid gap-6">
          <ChartPanel data={data} xAxis={xAxis} yAxis={yAxis} chartType={chartType} />
          <DataTable data={data} columns={columns} page={page} onPageChange={onPageChange} />
        </div>
      ) : (
        <div className="rounded-3xl border border-white/70 bg-white/80 p-8 text-center shadow-glow backdrop-blur">
          <h2 className="text-xl font-bold text-slate-950">No chart data available yet</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-500">
            The uploaded file needs at least one parsed dataset with usable columns before the chart can render.
          </p>
        </div>
      )}

      {saveDialogOpen ? (
        <SaveConfirmModal
          fileName={selectedFile?.name || 'this file'}
          rowsCount={data.length}
          columnsCount={columns.length}
          onConfirm={onConfirmSaveToMySql}
          onCancel={onCancelSaveToMySql}
          savingToMySql={savingToMySql}
        />
      ) : null}

      {saveSuccessDialogOpen ? (
        <SaveSuccessModal
          message={success || 'Data saved successfully.'}
          onClose={onCloseSaveSuccess}
        />
      ) : null}
    </div>
  );
}

function InfoCard({ title, description }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white/80 p-5 shadow-sm">
      <h3 className="text-base font-semibold text-slate-950">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
    </div>
  );
}

function Pill({ children }) {
  return <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">{children}</span>;
}

function MiniMetric({ label, value }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="mt-1 text-sm font-semibold text-white">{value}</div>
    </div>
  );
}

function SummaryCard({ label, value }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div className="text-xs uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-2 text-lg font-bold text-slate-950">{value}</div>
    </div>
  );
}

function Notice({ tone, text }) {
  const styles = tone === 'error'
    ? 'border-rose-200 bg-rose-50 text-rose-700'
    : tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : 'border-sky-200 bg-sky-50 text-sky-700';

  return (
    <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${styles}`}>
      {tone === 'loading' ? <Spinner /> : null}
      <span>{text}</span>
    </div>
  );
}

function SaveConfirmModal({ fileName, rowsCount, columnsCount, onConfirm, onCancel, savingToMySql }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/75 backdrop-blur-md"
        onClick={onCancel}
        aria-label="Close save confirmation dialog"
      />

      <div className="relative w-full max-w-2xl overflow-hidden rounded-[2.25rem] border border-white/10 bg-[linear-gradient(180deg,_rgba(15,23,42,0.98),_rgba(2,6,23,0.98))] text-white shadow-[0_35px_120px_rgba(2,6,23,0.65)] ring-1 ring-white/10">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-500" />
        <div className="absolute right-[-20px] top-[-20px] h-40 w-40 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="absolute bottom-[-24px] left-[-24px] h-44 w-44 rounded-full bg-sky-500/10 blur-3xl" />

        <div className="relative px-6 py-6 sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-full border border-white/10 bg-white/8 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-200">
              Confirm save
            </span>
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-100">
              Creates a fresh table
            </span>
          </div>

          <div className="mt-5 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-3xl font-bold tracking-tight text-white">Save to MySQL?</h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
                This will create a new table for <span className="font-semibold text-white">{fileName}</span> and insert every parsed row into your database.
              </p>
            </div>
            <div className="hidden rounded-3xl border border-white/10 bg-white/5 p-3 sm:block">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-400 to-cyan-400 text-slate-950 shadow-lg shadow-emerald-500/20">
                <DatabaseGlyph />
              </div>
            </div>
          </div>
        </div>

        <div className="relative space-y-5 border-t border-white/8 bg-white/3 px-6 py-6 sm:px-8">
          <div className="grid gap-3 sm:grid-cols-3">
            <MiniMetricLight label="Rows" value={rowsCount.toLocaleString()} />
            <MiniMetricLight label="Columns" value={columnsCount.toLocaleString()} />
            <MiniMetricLight label="Action" value="Create + insert" />
          </div>

          <div className="rounded-2xl border border-amber-400/15 bg-amber-400/10 px-4 py-3 text-sm leading-6 text-amber-50">
            A new table will be created automatically using the file name and timestamp. Existing tables are not overwritten.
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={savingToMySql}
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={savingToMySql}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 shadow-[0_16px_40px_rgba(16,185,129,0.25)] transition hover:translate-y-[-1px] hover:shadow-[0_18px_46px_rgba(16,185,129,0.32)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingToMySql ? <SpinnerDark /> : null}
              {savingToMySql ? 'Saving...' : 'Yes, save to MySQL'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NavMetric({ label, value }) {
  return (
    <div className="min-w-[5.5rem] rounded-2xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
      <div className="text-[10px] font-semibold uppercase text-slate-500">{label}</div>
      <div className="mt-0.5 truncate text-sm font-bold text-slate-950">{value}</div>
    </div>
  );
}

function SaveSuccessModal({ message, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-md"
        onClick={onClose}
        aria-label="Return to results page"
      />

      <div className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-emerald-100 bg-white p-6 text-center shadow-[0_30px_100px_rgba(15,23,42,0.28)]">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
          <CheckGlyph />
        </div>
        <h3 className="mt-5 text-2xl font-bold text-slate-950">Data saved successfully</h3>
        <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Return to page
        </button>
      </div>
    </div>
  );
}

function MiniMetricLight({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 shadow-inner shadow-black/10">
      <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="mt-1 text-sm font-semibold text-white">{value}</div>
    </div>
  );
}

function isNumericLike(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }

  if (typeof value === 'boolean') {
    return true;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    return Number.isFinite(Number(value));
  }

  return false;
}

function Spinner() {
  return <span className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700" aria-hidden="true" />;
}

function SpinnerDark() {
  return <span className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-slate-950/25 border-t-slate-950" aria-hidden="true" />;
}

function DatabaseGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-6 w-6">
      <ellipse cx="12" cy="5" rx="7" ry="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 5v6c0 1.66 3.13 3 7 3s7-1.34 7-3V5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5 11v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5 17v2c0 1.66 3.13 3 7 3s7-1.34 7-3v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function WorkbookGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-6 w-6">
      <path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 7h7M8 11h8M8 15h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5 3v18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function UploadGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
      <path d="M12 16V4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="m7 9 5-5 5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 16v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CalendarGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
      <path d="M7 3v3M17 3v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="2" />
      <path d="M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-8 w-8">
      <path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/10">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="mt-1 font-semibold text-white">{value}</div>
    </div>
  );
}
