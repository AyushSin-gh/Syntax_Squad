import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileSpreadsheet, X } from 'lucide-react';

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function FileUpload({ onFileSelect, selectedFile, onRemoveFile }) {
  const onDrop = useCallback((acceptedFiles) => {
    if (acceptedFiles.length > 0) {
      onFileSelect(acceptedFiles[0]);
    }
  }, [onFileSelect]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    maxSize: 250 * 1024 * 1024, // 250MB
    multiple: false,
  });

  return (
    <div className="glass-card">
      <div
        {...getRootProps()}
        className={`dropzone ${isDragActive ? 'dropzone--active' : ''}`}
        id="file-dropzone"
      >
        <input {...getInputProps()} id="file-input" />
        <div className="dropzone__icon">
          <Upload size={28} color="white" />
        </div>
        <p className="dropzone__title">
          {isDragActive ? 'Drop your file here...' : 'Drag & drop your dataset'}
        </p>
        <p className="dropzone__subtitle">
          or click to browse files (max 250MB)
        </p>
        <div className="dropzone__formats">
          <span className="dropzone__format-tag">.csv</span>
          <span className="dropzone__format-tag">.xlsx</span>
          <span className="dropzone__format-tag">.xls</span>
        </div>
      </div>

      {selectedFile && (
        <div className="file-info" id="selected-file-info">
          <div className="file-info__icon">
            <FileSpreadsheet size={22} color="white" />
          </div>
          <div className="file-info__details">
            <div className="file-info__name">{selectedFile.name}</div>
            <div className="file-info__size">{formatFileSize(selectedFile.size)}</div>
          </div>
          <button
            className="file-info__remove"
            onClick={(e) => { e.stopPropagation(); onRemoveFile(); }}
            aria-label="Remove file"
            id="remove-file-btn"
          >
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
