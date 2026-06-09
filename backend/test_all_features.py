import time
import requests
import os

BASE_URL = "http://localhost:8000"

def wait_for_completion(task_id):
    print(f"Waiting for task {task_id} to complete...")
    for _ in range(120): # Wait up to 4 mins (240s), polling every 2s
        resp = requests.get(f"{BASE_URL}/status/{task_id}")
        data = resp.json()
        print(f"Status: {data['status']}, Message: {data['message']}")
        if data['status'] == 'completed':
            return True
        if data['status'] == 'error':
            print("Error occurred!")
            return False
        time.sleep(2)
    print("Timeout!")
    return False

def test_file_upload():
    print("\n--- Testing File Upload ---")
    file_path = "../test_dataset.csv"
    if not os.path.exists(file_path):
        print(f"Test file not found at {file_path}")
        return
        
    with open(file_path, "rb") as f:
        resp = requests.post(f"{BASE_URL}/upload", files={"file": f})
    assert resp.status_code == 200, f"Upload failed: {resp.text}"
    task_id = resp.json()["task_id"]
    if wait_for_completion(task_id):
        res = requests.get(f"{BASE_URL}/results/{task_id}")
        assert res.status_code == 200
        data = res.json()
        assert "ai_report" in data
        assert "statistics" in data
        print("File Upload AI Report Snippet:", str(data.get("ai_report", ""))[:150])
        print("File Upload Test Passed!")
    else:
        print("File Upload Test Failed.")

def test_ingest_endpoint():
    print("\n--- Testing External Ingest (SharePoint) ---")
    payload = {
        "source_type": "sharepoint",
        "config": {
            "site_id": "test_site",
            "list_id": "test_list",
            "access_token": "dummy"
        }
    }
    resp = requests.post(f"{BASE_URL}/ingest", json=payload)
    assert resp.status_code == 200, f"Ingest failed: {resp.text}"
    task_id = resp.json()["task_id"]
    if wait_for_completion(task_id):
        res = requests.get(f"{BASE_URL}/results/{task_id}")
        assert res.status_code == 200
        data = res.json()
        assert "ai_report" in data
        assert "statistics" in data
        print("Ingest AI Report Snippet:", str(data.get("ai_report", ""))[:150])
        print("Ingest Test Passed!")
    else:
        print("Ingest Test Failed.")

if __name__ == "__main__":
    try:
        requests.get(BASE_URL)
    except:
        print("Server is not running. Start the server first.")
        exit(1)
        
    test_file_upload()
    test_ingest_endpoint()
