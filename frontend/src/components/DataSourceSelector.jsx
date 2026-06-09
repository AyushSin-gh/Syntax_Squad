import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileSpreadsheet, X, Database, Briefcase, BarChart, Server } from 'lucide-react';

const SOURCES = [
  { id: 'file', label: 'Local File', icon: FileSpreadsheet },
  { id: 'lms', label: 'LMS API', icon: Briefcase },
  { id: 'sharepoint', label: 'SharePoint', icon: Server },
  { id: 'powerbi', label: 'Power BI', icon: BarChart },
  { id: 'workforce', label: 'Workforce (HR)', icon: Database },
];

export default function DataSourceSelector({ onSourceSelect, selectedSource, onRemoveSource }) {
  const [activeTab, setActiveTab] = useState('file');
  const [configData, setConfigData] = useState({});

  const onDrop = useCallback((acceptedFiles) => {
    if (acceptedFiles.length > 0) {
      onSourceSelect({ type: 'file', file: acceptedFiles[0] });
    }
  }, [onSourceSelect]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    maxSize: 250 * 1024 * 1024,
    multiple: false,
  });

  const handleConfigChange = (e) => {
    setConfigData({ ...configData, [e.target.name]: e.target.value });
  };

  const handleSubmitConfig = (e) => {
    e.preventDefault();
    onSourceSelect({ type: activeTab, config: configData });
  };

  if (selectedSource) {
    return (
      <div className="file-info" id="selected-file-info">
        <div className="file-info__icon">
          {selectedSource.type === 'file' ? <FileSpreadsheet size={22} color="white" /> : <Database size={22} color="white" />}
        </div>
        <div className="file-info__details">
          <div className="file-info__name">
            {selectedSource.type === 'file' ? selectedSource.file.name : `${selectedSource.type.toUpperCase()} Integration`}
          </div>
          <div className="file-info__size">
            {selectedSource.type === 'file' ? 'Local Dataset' : 'API Connection Ready'}
          </div>
        </div>
        <button
          className="file-info__remove"
          onClick={(e) => { e.stopPropagation(); onRemoveSource(); setConfigData({}); }}
          aria-label="Remove source"
          id="remove-file-btn"
        >
          <X size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="glass-card source-selector">
      <div className="source-tabs" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
        {SOURCES.map(source => {
          const Icon = source.icon;
          const isActive = activeTab === source.id;
          return (
            <button
              key={source.id}
              onClick={() => { setActiveTab(source.id); setConfigData({}); }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem',
                background: isActive ? 'rgba(99, 102, 241, 0.2)' : 'transparent',
                border: isActive ? '1px solid rgba(99, 102, 241, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
                color: isActive ? '#fff' : 'var(--color-text-muted)',
                borderRadius: '8px', cursor: 'pointer', whiteSpace: 'nowrap'
              }}
            >
              <Icon size={16} />
              <span>{source.label}</span>
            </button>
          );
        })}
      </div>

      <div className="source-content">
        {activeTab === 'file' ? (
          <div {...getRootProps()} className={`dropzone ${isDragActive ? 'dropzone--active' : ''}`} id="file-dropzone">
            <input {...getInputProps()} id="file-input" />
            <div className="dropzone__icon">
              <Upload size={28} color="white" />
            </div>
            <p className="dropzone__title">
              {isDragActive ? 'Drop your file here...' : 'Drag & drop your dataset'}
            </p>
            <p className="dropzone__subtitle">or click to browse files (max 250MB)</p>
          </div>
        ) : (
          <form className="source-config-form" onSubmit={handleSubmitConfig} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>Endpoint URL / Context ID</label>
              <input 
                type="text" 
                name="endpoint" 
                placeholder="e.g. https://api.example.com" 
                onChange={handleConfigChange} 
                required 
                style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>
            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>Access Token / API Key</label>
              <input 
                type="password" 
                name="api_key" 
                placeholder="Secret Token (will not be stored locally)" 
                onChange={handleConfigChange} 
                required 
                style={{ padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>
            <button type="submit" className="btn btn--primary" style={{ marginTop: '0.5rem', width: '100%', justifyContent: 'center' }}>
              Connect & Import Data
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
