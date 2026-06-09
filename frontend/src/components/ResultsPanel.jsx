import { useState, useMemo } from 'react';
import {
  Table, BarChart3, FileText, Sparkles, LayoutDashboard,
  ArrowDown, ArrowUp, TrendingUp, Layers, Download, Check, CheckCircle2, Bot
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import DataGrid from './DataGrid';
import StatsPanel from './StatsPanel';
import ChartPanel from './ChartPanel';
import { downloadCleanedFile } from '../api';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ai_report', label: 'AI Insights', icon: Bot },
  { id: 'table',     label: 'Data Preview', icon: Table },
  { id: 'stats',     label: 'Statistics', icon: Sparkles },
  { id: 'charts',    label: 'Visualizations', icon: BarChart3 },
  { id: 'report',    label: 'Cleaning Report', icon: FileText },
];

/* -------- Power BI-style KPI Widget -------- */
function KpiCard({ label, value, subtext, icon: Icon, color }) {
  return (
    <div className="pbi-hero-kpi" style={{ '--kpi-color': color }}>
      <div className="pbi-hero-kpi__icon-bg">
        <Icon size={20} />
      </div>
      <div className="pbi-hero-kpi__content">
        <div className="pbi-hero-kpi__value">{value}</div>
        <div className="pbi-hero-kpi__label">{label}</div>
        {subtext && <div className="pbi-hero-kpi__sub">{subtext}</div>}
      </div>
    </div>
  );
}

/* -------- Dashboard Overview Tab -------- */
function DashboardOverview({ data }) {
  const { cleaning_report, statistics, charts, preview } = data;
  const numericCols = statistics ? Object.entries(statistics.columns).filter(
    ([, s]) => s.dtype.includes('int') || s.dtype.includes('float')
  ) : [];

  const rowsRemoved = cleaning_report
    ? cleaning_report.original_shape[0] - cleaning_report.cleaned_shape[0]
    : 0;

  return (
    <div className="pbi-overview">
      {/* Hero KPIs */}
      <div className="pbi-hero-row">
        <KpiCard
          label="Total Rows"
          value={statistics?.total_rows?.toLocaleString() || '0'}
          subtext={rowsRemoved > 0 ? `${rowsRemoved} rows cleaned` : 'No rows removed'}
          icon={Layers}
          color="#7c7ff5"
        />
        <KpiCard
          label="Columns"
          value={statistics?.total_columns || '0'}
          subtext={`${numericCols.length} numeric`}
          icon={Table}
          color="#9b8afb"
        />
        <KpiCard
          label="Charts Generated"
          value={charts?.length || '0'}
          subtext="Auto-generated"
          icon={BarChart3}
          color="#48bfe3"
        />
        <KpiCard
          label="Cleaning Actions"
          value={cleaning_report?.actions?.length || '0'}
          subtext="Automatic fixes"
          icon={Sparkles}
          color="#2dd4a8"
        />
      </div>

      {/* Quick Actions Log */}
      {cleaning_report?.actions?.length > 0 && (
        <div className="pbi-actions-card">
          <h4 className="pbi-actions-card__title">
            <FileText size={16} />
            Data Quality Actions
          </h4>
          <div className="pbi-actions-list">
            {cleaning_report.actions.map((action, i) => (
              <div className="pbi-action-item" key={i}>
                <span className="pbi-action-dot" />
                {action}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mini chart preview — show first 2 charts */}
      {charts && charts.length > 0 && (
        <div className="pbi-preview-section">
          <h4 className="pbi-actions-card__title">
            <TrendingUp size={16} />
            Chart Preview
          </h4>
          <ChartPanel charts={charts.slice(0, 2)} />
        </div>
      )}
    </div>
  );
}

/* ======== Main ResultsPanel ======== */
export default function ResultsPanel({ data, taskId }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isDownloading, setIsDownloading] = useState(false);

  if (!data) return null;

  const { cleaning_report, statistics, charts, preview, ai_report } = data;

  const handleDownload = async () => {
    if (!taskId) return;
    setIsDownloading(true);
    try {
      await downloadCleanedFile(taskId);
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="results-panel" id="results-panel">
      {/* Section Header */}
      <div className="pbi-panel-header">
        <div>
          <h2 className="section-title" style={{ marginBottom: 4 }}>
            <span className="section-title__accent" />
            Analysis Dashboard
          </h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
            Interactive insights generated from your dataset
          </p>
        </div>
        {taskId && (
          <button
            className="btn btn--success btn--sm"
            onClick={handleDownload}
            disabled={isDownloading}
            id="download-cleaned-btn"
          >
            <Download size={15} />
            {isDownloading ? 'Downloading...' : 'Download Cleaned CSV'}
          </button>
        )}
      </div>

      {/* Tab Bar */}
      <div className="results-panel__tabs" id="results-tabs">
        {TABS.map((tab) => {
          const IconComponent = tab.icon;
          return (
            <button
              key={tab.id}
              className={`results-panel__tab ${activeTab === tab.id ? 'results-panel__tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              id={`tab-${tab.id}`}
            >
              <IconComponent size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="pbi-tab-content">
        {activeTab === 'dashboard' && <DashboardOverview data={data} />}

        {activeTab === 'ai_report' && ai_report && (
          <div className="glass-card" style={{ padding: '2rem', color: 'var(--color-text-primary)' }}>
            <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Bot size={20} color="#6366f1" /> AI Analyst Report
            </h3>
            <div className="markdown-content">
              <ReactMarkdown>{ai_report}</ReactMarkdown>
            </div>
          </div>
        )}

        {activeTab === 'table' && preview && (
          <DataGrid columns={preview.columns} rows={preview.rows} />
        )}

        {activeTab === 'stats' && (
          <StatsPanel statistics={statistics} cleaningReport={cleaning_report} />
        )}

        {activeTab === 'charts' && (
          <ChartPanel charts={charts} />
        )}

        {activeTab === 'report' && (
          <div id="report-view">
            <div className="glass-card" style={{ padding: '1.5rem' }}>
              <h4 className="report-heading">
                <BarChart3 size={16} />
                Data Cleaning Summary
              </h4>

              {cleaning_report && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="stat-card">
                      <div className="stat-card__label">Before Cleaning</div>
                      <div className="stat-card__value" style={{ fontSize: '1.2rem' }}>
                        {cleaning_report.original_shape[0]} × {cleaning_report.original_shape[1]}
                      </div>
                      <div className="stat-card__change">rows × columns</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-card__label">After Cleaning</div>
                      <div className="stat-card__value" style={{ fontSize: '1.2rem' }}>
                        {cleaning_report.cleaned_shape[0]} × {cleaning_report.cleaned_shape[1]}
                      </div>
                      <div className="stat-card__change">rows × columns</div>
                    </div>
                  </div>

                  {cleaning_report.actions.length > 0 && (
                    <div>
                      <h5 style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--color-text-primary)' }}>
                        Actions Performed ({cleaning_report.actions.length})
                      </h5>
                      <ul className="report-action-list">
                        {cleaning_report.actions.map((action, i) => (
                          <li key={i} className="report-action-item">
                            <Check size={14} className="report-action-check" />
                            {action}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {cleaning_report.actions.length === 0 && (
                    <p className="report-clean-message">
                      <CheckCircle2 size={16} />
                      Your dataset was already clean — no actions needed.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
