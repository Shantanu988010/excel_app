import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

const CHART_COLORS = ['#0f172a', '#0ea5e9', '#14b8a6', '#f97316', '#8b5cf6'];
const MAX_VISIBLE_POINTS = 24;
const DENSE_DATA_THRESHOLD = 30;

const tooltipStyle = {
  borderRadius: '16px',
  border: '1px solid #e2e8f0',
  boxShadow: '0 20px 60px rgba(15, 23, 42, 0.12)'
};

function coerceNumericValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  return 0;
}

export default function ChartPanel({ data, xAxis, yAxis, chartType }) {
  const chartModel = useMemo(() => {
    const rawRows = data.map((row, index) => {
      const chartLabel = row?.[xAxis] === undefined || row?.[xAxis] === null || row?.[xAxis] === '' ? `Row ${index + 1}` : String(row[xAxis]);

      return {
        ...row,
        __chartLabel: chartLabel,
        __chartValue: coerceNumericValue(row?.[yAxis]),
        __rowIndex: index + 1
      };
    });

    if (rawRows.length <= DENSE_DATA_THRESHOLD) {
      return {
        denseMode: false,
        chartData: rawRows
      };
    }

    const bucketSize = Math.ceil(rawRows.length / MAX_VISIBLE_POINTS);
    const chartData = [];

    for (let startIndex = 0; startIndex < rawRows.length; startIndex += bucketSize) {
      const slice = rawRows.slice(startIndex, startIndex + bucketSize);
      const values = slice.map((entry) => entry.__chartValue).filter((value) => Number.isFinite(value));
      const count = values.length;
      const total = values.reduce((sum, value) => sum + value, 0);
      const average = count > 0 ? total / count : 0;
      const min = count > 0 ? Math.min(...values) : 0;
      const max = count > 0 ? Math.max(...values) : 0;
      const firstRow = slice[0];
      const lastRow = slice[slice.length - 1];

      chartData.push({
        __chartLabel: `${startIndex + 1}-${startIndex + slice.length}`,
        __chartValue: average,
        __bucketStart: startIndex + 1,
        __bucketEnd: startIndex + slice.length,
        __bucketCount: slice.length,
        __bucketTotal: total,
        __bucketAverage: average,
        __bucketMin: min,
        __bucketMax: max,
        __bucketFirstLabel: firstRow?.__chartLabel || '',
        __bucketLastLabel: lastRow?.__chartLabel || ''
      });
    }

    return {
      denseMode: true,
      chartData
    };
  }, [data, xAxis, yAxis]);

  const { chartData, denseMode } = chartModel;

  const ChartComponent = chartType === 'bar' ? BarChart : chartType === 'line' ? LineChart : AreaChart;

  const renderSeries = () => {
    if (chartType === 'bar') {
      return <Bar dataKey="__chartValue" radius={[10, 10, 0, 0]} fill="#0f172a">{chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}</Bar>;
    }

    if (chartType === 'line') {
      return <Line type="monotone" dataKey="__chartValue" stroke="#0f172a" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />;
    }

    return <Area type="monotone" dataKey="__chartValue" stroke="#0f172a" fill="url(#chartGradient)" strokeWidth={3} />;
  };

  const renderTooltip = ({ active, payload, label }) => {
    if (!active || !payload || payload.length === 0) {
      return null;
    }

    const point = payload[0]?.payload;

    return (
      <div className="min-w-[220px] rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl">
        <div className="text-sm font-semibold text-slate-950">{denseMode ? `Rows ${point.__bucketStart}-${point.__bucketEnd}` : label}</div>
        {denseMode ? (
          <div className="mt-2 space-y-1 text-sm text-slate-600">
            <div>Included rows: {point.__bucketCount}</div>
            <div>Average {yAxis}: {formatNumber(point.__bucketAverage)}</div>
            <div>Total {yAxis}: {formatNumber(point.__bucketTotal)}</div>
            <div>Min / Max: {formatNumber(point.__bucketMin)} / {formatNumber(point.__bucketMax)}</div>
            <div className="pt-1 text-xs text-slate-500">
              Source labels: {point.__bucketFirstLabel || 'n/a'}{point.__bucketLastLabel && point.__bucketLastLabel !== point.__bucketFirstLabel ? ` → ${point.__bucketLastLabel}` : ''}
            </div>
          </div>
        ) : (
          <div className="mt-2 space-y-1 text-sm text-slate-600">
            <div>{xAxis}: {String(label)}</div>
            <div>{yAxis}: {formatNumber(point?.__chartValue)}</div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-3xl border border-white/70 bg-white/90 p-5 shadow-glow backdrop-blur">
      <div className="mb-4 flex flex-col gap-1">
        <h3 className="text-lg font-bold text-slate-950">Interactive chart</h3>
        <p className="text-sm text-slate-500">
          {denseMode
            ? 'Dense mode is enabled to keep the chart readable. Each point summarizes a small bucket of rows, while the full detail remains in the table below.'
            : 'Updates instantly when you change the axis selection or chart style.'}
        </p>
      </div>

      <div className="h-[420px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ChartComponent data={chartData} margin={{ top: 12, right: 24, bottom: 16, left: 8 }}>
            <defs>
              <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="__chartLabel"
              tick={{ fill: '#475569', fontSize: 12 }}
              interval={denseMode ? 'preserveStartEnd' : 0}
              angle={denseMode || chartData.length > 10 ? -20 : 0}
              textAnchor={denseMode || chartData.length > 10 ? 'end' : 'middle'}
              height={denseMode || chartData.length > 10 ? 74 : 40}
            />
            <YAxis tick={{ fill: '#475569', fontSize: 12 }} />
            <Tooltip content={renderTooltip} contentStyle={tooltipStyle} cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }} />
            <Legend />
            {renderSeries()}
          </ChartComponent>
        </ResponsiveContainer>
      </div>

      {data.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Upload a workbook to see the chart render here.</p>
      ) : denseMode ? (
        <p className="mt-3 text-sm text-slate-500">
          Showing {chartData.length} summarized points for {data.length} rows so the chart stays readable without losing the full dataset in the table.
        </p>
      ) : null}
    </div>
  );
}

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '0';
  }

  if (Number.isInteger(value)) {
    return value.toLocaleString();
  }

  return value.toFixed(2);
}
