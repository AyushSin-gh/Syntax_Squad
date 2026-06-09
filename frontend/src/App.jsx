import { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';
import DataSourceSelector from './components/DataSourceSelector';
import ProcessingStatus from './components/ProcessingStatus';
import ResultsPanel from './components/ResultsPanel';
import { uploadSource, getTaskStatus, getResults, cleanupTask } from './api';
import {
  Database, Cpu, ShieldCheck, BarChart3, Download,
  Brain, AlertTriangle, CheckCircle2, X, Lock, Trash2, ArrowRight, Clock, Timer
} from 'lucide-react';

const SESSION_KEY = 'datainsight_session';
const IDLE_TIMEOUT_MS = 5 * 60 * 1000;      // 5 min idle → auto-clear
const IDLE_WARNING_MS = 4 * 60 * 1000;      // Warning at 4 min

// ---- IndexedDB Wrapper ----
const DB_NAME = 'DataInsightDB';
const STORE_NAME = 'historyStore';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e) => {
      e.target.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveSession(taskId, result, filename) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    
    return new Promise((resolve) => {
      const request = store.get('datainsight_history');
      request.onsuccess = () => {
        let data = request.result || { id: 'datainsight_history', history: [], savedAt: Date.now() };
        let history = data.history || [];
        
        history = history.filter(item => item.taskId !== taskId);
        history.unshift({ taskId, result, filename, timestamp: Date.now() });
        history = history.slice(0, 10); // Allow up to 10 items easily
        
        data.history = history;
        data.savedAt = Date.now();
        store.put(data).onsuccess = resolve;
      };
    });
  } catch (e) {
    console.error('IDB save error:', e);
  }
}

async function loadHistory() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    return new Promise((resolve) => {
      const request = store.get('datainsight_history');
      request.onsuccess = () => {
        const data = request.result;
        if (!data) return resolve(null);
        if (Date.now() - data.savedAt > IDLE_TIMEOUT_MS) {
          clearSession();
          return resolve(null);
        }
        resolve(data.history || []);
      };
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function clearSession() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete('datainsight_history');
  } catch {}
}

async function pingSession() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get('datainsight_history');
    request.onsuccess = () => {
      const data = request.result;
      if (data) {
        data.savedAt = Date.now();
        store.put(data);
      }
    };
  } catch {}
}

function App() {
  const [selectedSource, setSelectedSource] = useState(null);
  const [customRules, setCustomRules] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [taskId, setTaskId] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [isCleaning, setIsCleaning] = useState(false);
  const [isCleaned, setIsCleaned] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [idleWarning, setIdleWarning] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const pollingRef = useRef(null);
  const lastActivityRef = useRef(Date.now());
  const idleTimerRef = useRef(null);

  const [historyItems, setHistoryItems] = useState([]);
  const [showHistory, setShowHistory] = useState(false);

  // ---- Restore session on mount ----
  useEffect(() => {
    loadHistory().then(history => {
      if (history && history.length > 0) {
        setHistoryItems(history);
        const latest = history[0];
        setTaskId(latest.taskId);
        setResult(latest.result);
        if (latest.filename) {
          setSelectedSource({ type: 'file', file: { name: latest.filename }, isHistory: true });
        }
        setCurrentStep(5);
      }
    });
  }, []);

  // ---- Save session when result changes ----
  useEffect(() => {
    if (taskId && result) {
      const filename = selectedSource?.type === 'file' ? selectedSource.file.name : `${selectedSource?.type || 'External'} Integration`;
      saveSession(taskId, result, filename).then(() => {
        loadHistory().then(h => setHistoryItems(h || []));
      });
    }
  }, [taskId, result]);

  // ---- Idle timeout tracker ----
  const resetActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (idleWarning) setIdleWarning(false);
    if (sessionExpired) setSessionExpired(false);
  }, [idleWarning, sessionExpired]);

  useEffect(() => {
    // Only track idle when there is an active session
    if (!result) return;

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((e) => window.addEventListener(e, resetActivity, { passive: true }));

    idleTimerRef.current = setInterval(() => {
      const idle = Date.now() - lastActivityRef.current;
      if (idle >= IDLE_TIMEOUT_MS) {
        // Session expired
        clearSession();
        setSessionExpired(true);
        setIdleWarning(false);
        setResult(null);
        setTaskId(null);
        setSelectedSource(null);
        setCurrentStep(-1);
        clearInterval(idleTimerRef.current);
      } else if (idle >= IDLE_WARNING_MS) {
        setIdleWarning(true);
      }
    }, 5000);

    return () => {
      events.forEach((e) => window.removeEventListener(e, resetActivity));
      clearInterval(idleTimerRef.current);
    };
  }, [result, resetActivity]);

  // Close About/History panel on Escape key
  useEffect(() => {
    const handleEsc = (e) => { 
      if (e.key === 'Escape') {
        setShowAbout(false);
        setShowHistory(false);
      }
    };
    if (showAbout || showHistory) {
      document.addEventListener('keydown', handleEsc);
      return () => document.removeEventListener('keydown', handleEsc);
    }
  }, [showAbout, showHistory]);

  useEffect(() => {
    let stepInterval;
    if (isProcessing && currentStep < 4) {
      stepInterval = setInterval(() => {
        setCurrentStep((prev) => Math.min(prev + 1, 4));
      }, 1200);
    }
    return () => clearInterval(stepInterval);
  }, [isProcessing, currentStep]);

  useEffect(() => {
    if (!taskId || !isProcessing) return;
    pollingRef.current = setInterval(async () => {
      try {
        const status = await getTaskStatus(taskId);
        if (status.status === 'completed') {
          clearInterval(pollingRef.current);
          const fullResults = await getResults(taskId);
          setResult(fullResults);
          setIsProcessing(false);
          setCurrentStep(5);
          setIsCleaned(false);
        } else if (status.status === 'error') {
          clearInterval(pollingRef.current);
          setError(status.message || 'Processing failed.');
          setIsProcessing(false);
          setCurrentStep(-1);
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 2000);
    return () => clearInterval(pollingRef.current);
  }, [taskId, isProcessing]);

  const handleSourceSelect = (source) => {
    setSelectedSource(source);
    setError(null);
    setResult(null);
    setCurrentStep(-1);
    setIsCleaned(false);
    setSessionExpired(false);
  };

  const handleRemoveSource = () => {
    setSelectedSource(null);
    setError(null);
    setResult(null);
    setCurrentStep(-1);
    setIsCleaned(false);
  };

  const handleProcess = async () => {
    if (!selectedSource) return;
    setIsProcessing(true);
    setCurrentStep(0);
    setError(null);
    setResult(null);
    setIsCleaned(false);
    setSessionExpired(false);
    try {
      const response = await uploadSource(selectedSource, customRules);
      setTaskId(response.task_id);
      lastActivityRef.current = Date.now();
    } catch (err) {
      setError(err.message);
      setIsProcessing(false);
      setCurrentStep(-1);
    }
  };

  const handleCleanup = async () => {
    if (!taskId) return;
    setIsCleaning(true);
    try {
      await cleanupTask(taskId);
      setIsCleaned(true);
    } catch (err) {
      console.error('Cleanup failed:', err);
    } finally {
      setIsCleaning(false);
    }
  };

  const handleReset = () => {
    // DO NOT call clearSession() here, otherwise starting a new analysis wipes the entire history!
    setSelectedSource(null);
    setCustomRules('');
    setIsProcessing(false);
    setCurrentStep(-1);
    setTaskId(null);
    setResult(null);
    setError(null);
    setIsCleaned(false);
    setSessionExpired(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <header className="topbar">
        <button className="topbar__brand" onClick={handleReset} id="logo-btn">
          <div className="topbar__logo">
            <Database size={16} color="white" />
          </div>
          <span className="topbar__name">DataInsight</span>
        </button>

        <div className="topbar__right">
          {historyItems.length > 0 && (
            <button className="topbar__link" onClick={() => setShowHistory(true)}>
              <Clock size={14} style={{ marginRight: '4px' }} />
              History ({historyItems.length})
            </button>
          )}
          {result && (
            <div className="topbar__pill topbar__pill--session">
              <Timer size={12} />
              <span>Session active</span>
            </div>
          )}
          <div className="topbar__pill">
            <Lock size={12} />
            <span>Zero-storage</span>
          </div>
          <button className="topbar__link" onClick={() => setShowAbout(true)}>
            About
          </button>
        </div>
      </header>

      {/* ---- Idle Warning Banner ---- */}
      {idleWarning && (
        <div className="idle-banner idle-banner--warning">
          <Clock size={15} />
          <span>Session will expire in 1 minute due to inactivity. Move your mouse to stay active.</span>
          <button className="idle-banner__dismiss" onClick={resetActivity}><X size={14} /></button>
        </div>
      )}

      {/* ---- Session Expired Banner ---- */}
      {sessionExpired && !result && (
        <div className="idle-banner idle-banner--expired">
          <AlertTriangle size={15} />
          <span>Your session expired due to inactivity. Upload a new file to start again.</span>
          <button className="idle-banner__dismiss" onClick={() => setSessionExpired(false)}><X size={14} /></button>
        </div>
      )}

      {/* ---- Main Content ---- */}
      <main className="main">
        {/* Hero — only when no results */}
        {!result && (
          <div className="hero" id="home">
            <h1 className="hero__title">
              Clean, analyze, and visualize<br />your data in one click.
            </h1>
            <p className="hero__sub">
              Multi-agent AI pipeline. No data stored. Results in seconds.
            </p>

            <div className="hero__chips">
              <span className="chip"><Brain size={13} /> 5 AI Agents</span>
              <span className="chip"><ShieldCheck size={13} /> Private by design</span>
              <span className="chip"><BarChart3 size={13} /> Auto-visualize</span>
            </div>
          </div>
        )}

        {/* Upload zone */}
        {!result && (
          <section className="upload-zone" id="upload-section">
            <DataSourceSelector
              onSourceSelect={handleSourceSelect}
              selectedSource={selectedSource}
              onRemoveSource={handleRemoveSource}
            />

            {selectedSource && !isProcessing && (
              <div className="custom-rules-container">
                <label htmlFor="customRules" className="custom-rules-label">
                  Personalized Cleaning Rules (Optional)
                </label>
                <textarea
                  id="customRules"
                  className="custom-rules-input"
                  placeholder="e.g. Drop rows where Age > 100. Replace missing Cabin values with 'Unknown'."
                  value={customRules}
                  onChange={(e) => setCustomRules(e.target.value)}
                  rows={3}
                />
              </div>
            )}

            {selectedSource && !isProcessing && (
              <button className="btn btn--primary btn--launch" onClick={handleProcess} id="process-btn">
                <Cpu size={16} />
                Analyze Dataset
                <ArrowRight size={16} />
              </button>
            )}

            {error && (
              <div className="inline-error" id="error-message">
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
            )}
          </section>
        )}

        {/* Processing Modal Overlay */}
        {(isProcessing || currentStep >= 5) && !result && (
          <div className="processing-overlay">
            <section className="processing-wrap" id="status-section">
              <ProcessingStatus status="processing" currentStep={currentStep} />
            </section>
          </div>
        )}

        {/* Results */}
        {result && (
          <section className="results-wrap" id="results-section">
            {/* Privacy strip */}
            <div className="privacy-strip">
              <div className="privacy-strip__left">
                <ShieldCheck size={16} />
                <span>Your data auto-deletes in 5 min.</span>
              </div>
              <div className="privacy-strip__right">
                {isCleaned ? (
                  <span className="privacy-strip__done"><CheckCircle2 size={14} /> Deleted</span>
                ) : (
                  <button className="privacy-strip__btn" onClick={handleCleanup} disabled={isCleaning}>
                    <Trash2 size={13} />
                    {isCleaning ? 'Deleting...' : 'Delete now'}
                  </button>
                )}
                <button className="privacy-strip__btn privacy-strip__btn--new" onClick={handleReset}>
                  New analysis
                </button>
              </div>
            </div>

            <ResultsPanel data={result} taskId={taskId} />
          </section>
        )}
      </main>

      {/* ---- Footer (compact) ---- */}
      <footer className="compact-footer">
        <span>DataInsight AI</span>
        <span className="compact-footer__sep">·</span>
        <span>CrewAI + Groq</span>
        <span className="compact-footer__sep">·</span>
        <button onClick={() => setShowAbout(true)} className="compact-footer__link">Privacy</button>
      </footer>

      {/* ---- About Panel (slide-over) ---- */}
      {showAbout && (
        <div className="panel-overlay" onClick={() => setShowAbout(false)}>
          <aside className="panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel__head">
              <h2>About DataInsight</h2>
              <button className="panel__close" onClick={() => setShowAbout(false)}>
                <X size={20} />
              </button>
            </div>

            <div className="panel__body">
              <p className="panel__intro">
                DataInsight uses a multi-agent AI architecture to clean, analyze, and visualize datasets automatically. Built for privacy and speed.
              </p>

              <div className="panel__section">
                <h3>How it works</h3>
                <ol className="panel__steps">
                  <li><strong>Upload</strong> — Drop a CSV or Excel file. It never touches a database.</li>
                  <li><strong>Process</strong> — A deterministic Python engine cleans the data and generates charts instantly. Then, specialized AI agents (Manager, Planner, Analyst) collaborate to find deep insights.</li>
                  <li><strong>Results</strong> — Get interactive charts, statistics, a comprehensive AI analysis report, and a downloadable cleaned file.</li>
                </ol>
              </div>

              <div className="panel__section">
                <h3>Capabilities</h3>
                <ul className="panel__list">
                  <li>
                    <Brain size={15} />
                    <div><strong>Hybrid AI Architecture</strong><br />Fast heuristic data cleaning combined with Llama 3.3 70B AI for deep statistical insights.</div>
                  </li>
                  <li>
                    <BarChart3 size={15} />
                    <div><strong>Auto-Generated Dashboards</strong><br />Distributions, correlations, and statistical summaries via Plotly.</div>
                  </li>
                  <li>
                    <Download size={15} />
                    <div><strong>Instant Download</strong><br />Get the cleaned CSV immediately after processing.</div>
                  </li>
                </ul>
              </div>

              <div className="panel__section panel__privacy">
                <h3><ShieldCheck size={16} /> Privacy Commitment</h3>
                <div className="panel__privacy-grid">
                  <div className="priv-item">
                    <CheckCircle2 size={14} />
                    <span>No database — all data lives in volatile memory</span>
                  </div>
                  <div className="priv-item">
                    <CheckCircle2 size={14} />
                    <span>Files auto-purged within 5 minutes</span>
                  </div>
                  <div className="priv-item">
                    <CheckCircle2 size={14} />
                    <span>One-click immediate deletion available</span>
                  </div>
                  <div className="priv-item">
                    <CheckCircle2 size={14} />
                    <span>Zero third-party data sharing</span>
                  </div>
                </div>
              </div>

              <div className="panel__section">
                <h3><Timer size={16} /> Session Management</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', lineHeight: 1.5 }}>
                  Your results are stored locally so they persist across page refreshes. After 5 minutes of inactivity, your data auto-clears for privacy.
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ---- History Panel (slide-over) ---- */}
      {showHistory && (
        <div className="panel-overlay" onClick={() => setShowHistory(false)}>
          <aside className="panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel__head">
              <h2>Session History</h2>
              <button className="panel__close" onClick={() => setShowHistory(false)}>
                <X size={20} />
              </button>
            </div>
            
            <div className="panel__body">
              <p className="panel__intro">
                Recent datasets analyzed in this session. History is cleared automatically after 5 minutes of inactivity.
              </p>

              <div className="history-list">
                {historyItems.map((item, idx) => (
                  <button 
                    key={item.taskId} 
                    className={`history-item ${item.taskId === taskId ? 'history-item--active' : ''}`}
                    onClick={() => {
                      setTaskId(item.taskId);
                      setResult(item.result);
                      setSelectedSource({ type: 'file', file: { name: item.filename }, isHistory: true });
                      setCurrentStep(5);
                      setShowHistory(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <div className="history-item__icon">
                      <Database size={16} />
                    </div>
                    <div className="history-item__info">
                      <span className="history-item__name">{item.filename}</span>
                      <span className="history-item__time">
                        {new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              
              <button className="btn btn--secondary" style={{width: '100%', marginTop: '20px'}} onClick={() => {
                clearSession();
                setHistoryItems([]);
                setShowHistory(false);
                handleReset();
              }}>
                <Trash2 size={14} /> Clear History
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

export default App;
