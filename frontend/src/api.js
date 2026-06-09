const API_BASE = 'http://localhost:8000';

export async function uploadSource(source, customRules = '') {
  let response;

  if (source.type === 'file') {
    const formData = new FormData();
    formData.append('file', source.file);
    if (customRules) {
      formData.append('custom_rules', customRules);
    }
    response = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      body: formData,
    });
  } else {
    response = await fetch(`${API_BASE}/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source_type: source.type,
        config: source.config,
        custom_rules: customRules || undefined,
      }),
    });
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || `Upload failed: ${response.statusText}`);
  }

  return response.json();
}

export async function getTaskStatus(taskId) {
  const response = await fetch(`${API_BASE}/status/${taskId}`);

  if (!response.ok) {
    throw new Error(`Status check failed: ${response.statusText}`);
  }

  return response.json();
}

export async function getResults(taskId) {
  const response = await fetch(`${API_BASE}/results/${taskId}`);

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || `Failed to fetch results: ${response.statusText}`);
  }

  return response.json();
}

export async function downloadCleanedFile(taskId) {
  const response = await fetch(`${API_BASE}/download/${taskId}`);

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Download failed.');
  }

  const blob = await response.blob();
  const contentDisposition = response.headers.get('content-disposition');
  let filename = 'cleaned_dataset.csv';
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  // Trigger browser download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function cleanupTask(taskId) {
  const response = await fetch(`${API_BASE}/cleanup/${taskId}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Cleanup failed.');
  }

  return response.json();
}
