import { useEffect, useRef, useState, useMemo } from 'react';
import { BarChart3, PieChart, TrendingUp, Grid3X3, Filter, Maximize2, Minimize2, Download } from 'lucide-react';

/* ------------------------------------------------------------------
   Power BI-Style Chart Dashboard
   Uses Plotly.js directly (NOT the React wrapper) for maximum
   compatibility with React 19 and full control over rendering.
   ------------------------------------------------------------------ */

// Lazy-load Plotly from the already-installed dist-min bundle
let PlotlyModule = null;
function getPlotly() {
  if (!PlotlyModule) {
    PlotlyModule = import('plotly.js-dist-min');
  }
  return PlotlyModule;
}

/* -------- Single Chart Tile -------- */
function ChartTile({ chart, onExpand }) {
  const containerRef = useRef(null);
  const plotRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    getPlotly().then((Plotly) => {
      if (cancelled || !containerRef.current) return;

      const layout = {
        ...chart.layout,
        autosize: true,
        height: 340,
        margin: chart.layout?.margin || { l: 50, r: 20, t: 36, b: 50 },
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { color: '#94a3b8', family: 'Inter, sans-serif', size: 12 },
      };

      const config = {
        responsive: true,
        displayModeBar: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d', 'sendDataToCloud'],
        modeBarButtonsToAdd: [],
      };

      Plotly.default.newPlot(containerRef.current, chart.data, layout, config);
      plotRef.current = containerRef.current;
    });

    return () => {
      cancelled = true;
      if (plotRef.current) {
        getPlotly().then((Plotly) => {
          try { Plotly.default.purge(plotRef.current); } catch (_) { /* ignore */ }
        });
      }
    };
  }, [chart]);

  // Resize observer for responsive behavior
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(() => {
      getPlotly().then((Plotly) => {
        if (containerRef.current) {
          Plotly.default.Plots.resize(containerRef.current);
        }
      });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const handleDownloadChart = async (format = 'png') => {
    if (!containerRef.current) return;
    const Plotly = await getPlotly();
    Plotly.default.downloadImage(containerRef.current, {
      format,
      width: 1200,
      height: 700,
      filename: chart.title.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase(),
    });
  };

  const typeLabel = chart.type === 'histogram' ? 'Distribution'
    : chart.type === 'scatter' ? 'Scatter'
    : chart.type === 'heatmap' ? 'Correlation'
    : chart.type === 'bar' ? 'Bar'
    : chart.type === 'box' ? 'Box Plot'
    : 'Chart';

  return (
    <div className="pbi-tile" id={`chart-tile-${chart.id}`}>
      <div className="pbi-tile__header">
        <div className="pbi-tile__title-group">
          <span className="pbi-tile__type-badge">{typeLabel}</span>
          <h4 className="pbi-tile__title">{chart.title}</h4>
        </div>
        <div className="pbi-tile__actions">
          <button className="pbi-tile__expand" onClick={() => handleDownloadChart('png')} title="Download as PNG">
            <Download size={14} />
          </button>
          <button className="pbi-tile__expand" onClick={() => onExpand(chart)} title="Expand chart">
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
      <div className="pbi-tile__chart" ref={containerRef} />
    </div>
  );
}

/* -------- Expanded Modal View -------- */
function ExpandedChart({ chart, onClose }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!chart || !containerRef.current) return;
    getPlotly().then((Plotly) => {
      if (!containerRef.current) return;

      const layout = {
        ...chart.layout,
        autosize: true,
        height: 560,
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { color: '#94a3b8', family: 'Inter, sans-serif', size: 13 },
      };

      Plotly.default.newPlot(containerRef.current, chart.data, layout, { responsive: true, displaylogo: false });
    });

    return () => {
      if (containerRef.current) {
        getPlotly().then((Plotly) => {
          try { Plotly.default.purge(containerRef.current); } catch (_) { /* ignore */ }
        });
      }
    };
  }, [chart]);

  if (!chart) return null;

  return (
    <div className="pbi-modal-overlay" onClick={onClose}>
      <div className="pbi-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pbi-modal__header">
          <h3>{chart.title}</h3>
          <button className="pbi-tile__expand" onClick={onClose}>
            <Minimize2 size={16} />
          </button>
        </div>
        <div ref={containerRef} style={{ width: '100%' }} />
      </div>
    </div>
  );
}

/* -------- Chart Type Filter -------- */
const CHART_FILTERS = [
  { key: 'all', label: 'All Charts', icon: Grid3X3 },
  { key: 'histogram', label: 'Distribution', icon: BarChart3 },
  { key: 'scatter', label: 'Scatter', icon: TrendingUp },
  { key: 'heatmap', label: 'Correlation', icon: PieChart },
  { key: 'bar', label: 'Bar', icon: BarChart3 },
  { key: 'box', label: 'Box Plots', icon: Filter },
];

/* -------- Main ChartPanel Component -------- */
export default function ChartPanel({ charts }) {
  const [activeFilter, setActiveFilter] = useState('all');
  const [expandedChart, setExpandedChart] = useState(null);

  // Count charts per type
  const typeCounts = useMemo(() => {
    if (!charts) return {};
    const counts = { all: charts.length };
    charts.forEach((c) => {
      counts[c.type] = (counts[c.type] || 0) + 1;
    });
    return counts;
  }, [charts]);

  const availableFilters = useMemo(() => {
    if (!charts) return [];
    const types = new Set(charts.map((c) => c.type));
    return CHART_FILTERS.filter((f) => f.key === 'all' || types.has(f.key));
  }, [charts]);

  const filteredCharts = useMemo(() => {
    if (!charts) return [];
    if (activeFilter === 'all') return charts;
    return charts.filter((c) => c.type === activeFilter);
  }, [charts, activeFilter]);

  if (!charts || charts.length === 0) {
    return (
      <div className="pbi-empty">
        <BarChart3 size={48} strokeWidth={1} />
        <p>No visualizations available yet.</p>
        <span>Upload a dataset with numeric or categorical columns to auto-generate charts.</span>
      </div>
    );
  }

  return (
    <div className="pbi-dashboard" id="pbi-dashboard">
      {/* KPI Row */}
      <div className="pbi-kpi-row">
        <div className="pbi-kpi">
          <div className="pbi-kpi__value">{charts.length}</div>
          <div className="pbi-kpi__label">Total Charts</div>
        </div>
        <div className="pbi-kpi">
          <div className="pbi-kpi__value">
            {charts.filter((c) => c.type === 'histogram').length}
          </div>
          <div className="pbi-kpi__label">Distributions</div>
        </div>
        <div className="pbi-kpi">
          <div className="pbi-kpi__value">
            {charts.filter((c) => c.type === 'scatter' || c.type === 'heatmap').length}
          </div>
          <div className="pbi-kpi__label">Correlations</div>
        </div>
        <div className="pbi-kpi">
          <div className="pbi-kpi__value">
            {new Set(charts.map((c) => c.type)).size}
          </div>
          <div className="pbi-kpi__label">Chart Types</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="pbi-filter-bar">
        <Filter size={14} style={{ color: 'var(--text-3)', marginRight: 8 }} />
        {availableFilters.map((f) => {
          const Icon = f.icon;
          const count = typeCounts[f.key] || 0;
          return (
            <button
              key={f.key}
              className={`pbi-filter-btn ${activeFilter === f.key ? 'pbi-filter-btn--active' : ''}`}
              onClick={() => setActiveFilter(f.key)}
            >
              <Icon size={13} />
              {f.label}
              <span style={{ opacity: 0.6, marginLeft: 2 }}>({count})</span>
            </button>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="pbi-grid">
        {filteredCharts.map((chart) => (
          <ChartTile key={chart.id} chart={chart} onExpand={setExpandedChart} />
        ))}
      </div>

      {/* Expanded Modal */}
      {expandedChart && (
        <ExpandedChart chart={expandedChart} onClose={() => setExpandedChart(null)} />
      )}
    </div>
  );
}
