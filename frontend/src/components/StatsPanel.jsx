import { Hash, Type, Calendar, ToggleLeft, Eraser, Check } from 'lucide-react';

function getTypeIcon(dtype) {
  if (dtype.includes('int') || dtype.includes('float')) return Hash;
  if (dtype.includes('datetime')) return Calendar;
  if (dtype.includes('bool')) return ToggleLeft;
  return Type;
}

function formatNumber(val) {
  if (val === undefined || val === null) return '—';
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return val.toLocaleString();
    return val.toLocaleString(undefined, { maximumFractionDigits: 4 });
  }
  return String(val);
}

export default function StatsPanel({ statistics, cleaningReport }) {
  if (!statistics) return null;

  const { total_rows, total_columns, memory_usage_mb, columns } = statistics;
  const numericCols = Object.entries(columns).filter(
    ([, s]) => s.dtype.includes('int') || s.dtype.includes('float')
  );

  return (
    <div id="stats-panel">
      {/* Summary Cards */}
      <div className="stats-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="stat-card">
          <div className="stat-card__label">Total Rows</div>
          <div className="stat-card__value">{total_rows.toLocaleString()}</div>
          {cleaningReport && (
            <div className="stat-card__change">
              Originally {cleaningReport.original_shape[0].toLocaleString()} rows
            </div>
          )}
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Columns</div>
          <div className="stat-card__value">{total_columns}</div>
          {cleaningReport && (
            <div className="stat-card__change">
              Originally {cleaningReport.original_shape[1]} columns
            </div>
          )}
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Memory Usage</div>
          <div className="stat-card__value">{memory_usage_mb} MB</div>
          <div className="stat-card__change">In-memory size after cleaning</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Actions Taken</div>
          <div className="stat-card__value">{cleaningReport?.actions?.length || 0}</div>
          <div className="stat-card__change">Automatic cleaning steps</div>
        </div>
      </div>

      {/* Cleaning Actions */}
      {cleaningReport?.actions?.length > 0 && (
        <div className="glass-card" style={{ marginBottom: '1.5rem', padding: '1.25rem' }}>
          <h4 className="stats-actions-heading">
            <Eraser size={16} />
            Cleaning Actions Performed
          </h4>
          <ul className="stats-action-list">
            {cleaningReport.actions.map((action, i) => (
              <li key={i} className="stats-action-item">
                <Check size={14} className="stats-action-check" />
                {action}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Column Details Table */}
      {numericCols.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.75rem' }}>
            Numeric Column Statistics
          </h4>
          <div className="data-table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Column</th>
                  <th>Type</th>
                  <th>Non-Null</th>
                  <th>Mean</th>
                  <th>Std</th>
                  <th>Min</th>
                  <th>Median</th>
                  <th>Max</th>
                </tr>
              </thead>
              <tbody>
                {numericCols.map(([name, s]) => {
                  const Icon = getTypeIcon(s.dtype);
                  return (
                    <tr key={name}>
                      <td style={{ fontWeight: 500, color: 'var(--color-text-primary)' }}>{name}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Icon size={12} style={{ color: 'var(--color-text-accent)' }} />
                          {s.dtype}
                        </span>
                      </td>
                      <td>{s.non_null_count.toLocaleString()}</td>
                      <td>{formatNumber(s.mean)}</td>
                      <td>{formatNumber(s.std)}</td>
                      <td>{formatNumber(s.min)}</td>
                      <td>{formatNumber(s.median)}</td>
                      <td>{formatNumber(s.max)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
