from fastapi import FastAPI, UploadFile, File, BackgroundTasks, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional, Any
import shutil
import os
import uuid
import json
import asyncio
import threading
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

from data_processor import process_dataset
from connectors import get_connector
from workflow import DataInsightCrew

class IngestRequest(BaseModel):
    source_type: str
    config: dict
    custom_rules: Optional[str] = None

app = FastAPI(title="Data Insight Orchestration API")

# Setup CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage (Zero DB policy)
tasks_store = {}

# Auto cleanup timer (5 minutes to match frontend session timeout)
AUTO_CLEANUP_SECONDS = 300

class TaskResponse(BaseModel):
    task_id: str
    status: str
    message: str


class DataResponse(BaseModel):
    task_id: str
    status: str
    cleaning_report: Optional[Any] = None
    statistics: Optional[Any] = None
    charts: Optional[Any] = None
    preview: Optional[Any] = None
    ai_report: Optional[str] = None


def _cleanup_task_files(task_id: str):
    """Remove uploaded and cleaned files from disk for privacy."""
    task = tasks_store.get(task_id)
    if not task:
        return

    for key in ("file_path", "cleaned_file_path"):
        path = task.get(key)
        if path and os.path.exists(path):
            try:
                os.remove(path)
            except OSError:
                pass

    task["files_deleted"] = True


def _schedule_cleanup(task_id: str, delay: int = AUTO_CLEANUP_SECONDS):
    """Schedule automatic file deletion after a delay."""
    def _delayed_cleanup():
        import time
        time.sleep(delay)
        _cleanup_task_files(task_id)
        # Also remove from in-memory store after cleanup
        tasks_store.pop(task_id, None)

    t = threading.Thread(target=_delayed_cleanup, daemon=True)
    t.start()


def run_processing_background(task_id: str, file_path: str, custom_rules: str = None):
    """Background task: run the data processing pipeline."""
    tasks_store[task_id]["status"] = "processing"
    tasks_store[task_id]["step"] = "loading"

    try:
        # Step 1: Data processing pipeline (deterministic + optional LLM rules)
        tasks_store[task_id]["step"] = "cleaning"
        result = process_dataset(file_path, custom_rules)

        # Save early result so we don't lose it if AI fails
        tasks_store[task_id]["result"] = result
        tasks_store[task_id]["cleaned_file_path"] = result.get("cleaned_file_path")

        # Step 2: Run True CrewAI Workflow
        tasks_store[task_id]["step"] = "AI Analysis"
        crew = DataInsightCrew(file_path)
        ai_result = crew.run()
        
        # Attach the output string of the workflow to ai_report
        tasks_store[task_id]["result"]["ai_report"] = str(ai_result)

        tasks_store[task_id]["status"] = "completed"
        tasks_store[task_id]["step"] = "done"

        # Schedule automatic cleanup for privacy
        _schedule_cleanup(task_id)

    except Exception as e:
        tasks_store[task_id]["status"] = "error"
        tasks_store[task_id]["error"] = str(e)
        # Still clean up the uploaded file on error
        _cleanup_task_files(task_id)

def run_ingest_background(task_id: str, request: IngestRequest):
    try:
        connector = get_connector(request.source_type)
        df = connector.fetch_data(request.config)
        
        # Save to a temporary file
        file_path = os.path.abspath(f"uploads/{task_id}_{request.source_type}_data.csv")
        df.to_csv(file_path, index=False)
        
        tasks_store[task_id]["file_path"] = file_path
        
        # Now pass it to the processing pipeline
        run_processing_background(task_id, file_path, request.custom_rules)
    except Exception as e:
        tasks_store[task_id]["status"] = "error"
        tasks_store[task_id]["error"] = str(e)


@app.post("/ingest", response_model=TaskResponse)
async def ingest_dataset(background_tasks: BackgroundTasks, request: IngestRequest):
    """Ingest data from an external source and start processing."""
    task_id = str(uuid.uuid4())
    os.makedirs("uploads", exist_ok=True)
    
    tasks_store[task_id] = {
        "status": "ingesting",
        "step": "queued",
        "result": None,
        "error": None,
        "files_deleted": False,
        "cleaned_file_path": None,
        "custom_rules": request.custom_rules,
        "source_type": request.source_type,
        "filename": f"{request.source_type}_dataset.csv",
    }

    background_tasks.add_task(run_ingest_background, task_id, request)

    return TaskResponse(task_id=task_id, status="ingesting", message="Ingestion started.")


@app.post("/upload", response_model=TaskResponse)
async def upload_dataset(
    background_tasks: BackgroundTasks, 
    file: UploadFile = File(...),
    custom_rules: str = Form(None)
):
    """Upload a CSV or Excel file and start processing."""
    # Validate file extension
    filename = file.filename.lower()
    if not any(filename.endswith(ext) for ext in ('.csv', '.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Only CSV and Excel files are supported.")

    # Validate file size (250MB limit)
    task_id = str(uuid.uuid4())
    os.makedirs("uploads", exist_ok=True)
    file_path = os.path.abspath(f"uploads/{task_id}_{file.filename}")

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    file_size = os.path.getsize(file_path)
    if file_size > 250 * 1024 * 1024:
        os.remove(file_path)
        raise HTTPException(status_code=413, detail="File exceeds 250MB limit.")

    tasks_store[task_id] = {
        "status": "uploaded",
        "step": "queued",
        "file_path": file_path,
        "filename": file.filename,
        "file_size": file_size,
        "result": None,
        "error": None,
        "files_deleted": False,
        "cleaned_file_path": None,
        "custom_rules": custom_rules,
    }

    background_tasks.add_task(run_processing_background, task_id, file_path, custom_rules)

    return TaskResponse(task_id=task_id, status="uploaded", message="File uploaded. Processing started.")


@app.get("/status/{task_id}", response_model=TaskResponse)
async def get_status(task_id: str):
    """Check the processing status of a task."""
    task = tasks_store.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")

    return TaskResponse(
        task_id=task_id,
        status=task["status"],
        message=task.get("step", "") if task["status"] != "error" else task.get("error", "Unknown error"),
    )


@app.get("/results/{task_id}")
async def get_results(task_id: str):
    """Get the full structured results for a completed task."""
    task = tasks_store.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")

    if task["status"] == "error":
        raise HTTPException(status_code=500, detail=task.get("error", "Processing failed."))

    if task["status"] != "completed":
        return {"task_id": task_id, "status": task["status"], "message": "Still processing..."}

    result = task["result"]
    return {
        "task_id": task_id,
        "status": "completed",
        "cleaning_report": result["cleaning_report"],
        "statistics": result["statistics"],
        "charts": result["charts"],
        "preview": result["preview"],
        "ai_report": result.get("ai_report"),
    }


@app.get("/download/{task_id}")
async def download_cleaned_file(task_id: str):
    """Download the cleaned dataset CSV. File is deleted after download for privacy."""
    task = tasks_store.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")

    if task["status"] != "completed":
        raise HTTPException(status_code=400, detail="Processing not completed yet.")

    cleaned_path = task.get("cleaned_file_path")
    if not cleaned_path or not os.path.exists(cleaned_path):
        raise HTTPException(status_code=410, detail="File already deleted for privacy. Please re-upload to process again.")

    original_name = task.get("filename", "dataset.csv")
    clean_name = original_name.rsplit('.', 1)[0] + '_cleaned.csv'

    return FileResponse(
        path=cleaned_path,
        media_type="text/csv",
        filename=clean_name,
        headers={"Content-Disposition": f'attachment; filename="{clean_name}"'}
    )


@app.delete("/cleanup/{task_id}")
async def cleanup_task(task_id: str):
    """Immediately delete all files associated with a task for user privacy."""
    task = tasks_store.get(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")

    if task.get("files_deleted"):
        return {"message": "Files already deleted."}

    _cleanup_task_files(task_id)
    return {"message": "All uploaded and processed files have been permanently deleted."}


@app.get("/privacy-info")
def privacy_info():
    """Return a summary of the privacy policy for the frontend About section."""
    return {
        "storage": "in-memory only",
        "database": "none",
        "auto_delete_seconds": AUTO_CLEANUP_SECONDS,
        "policies": [
            "No database is used — all task data lives in server memory only.",
            "Uploaded files are auto-deleted after processing or within 5 minutes.",
            "Users can trigger immediate file deletion at any time.",
            "No data is shared with third parties or persisted to disk long-term.",
            "Cleaned files are available for download only until auto-cleanup runs.",
        ],
    }


@app.get("/")
def read_root():
    return {"message": "Welcome to the DataInsight AI API. Use POST /upload to process a dataset."}

# reload
