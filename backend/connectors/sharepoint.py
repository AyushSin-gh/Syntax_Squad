from . import BaseConnector
import pandas as pd
from typing import Dict, Any

class SharePointConnector(BaseConnector):
    def fetch_data(self, config: Dict[str, Any]) -> pd.DataFrame:
        """
        Stub for fetching data from SharePoint via Microsoft Graph API.
        Expected config:
        - site_id: SharePoint site ID
        - list_id: specific list ID
        - access_token: OAuth token
        """
        return pd.DataFrame([
            {"item_id": 1, "title": "Project Alpha", "status": "In Progress", "budget": 10000},
            {"item_id": 2, "title": "Project Beta", "status": "Completed", "budget": 15000},
            {"item_id": 3, "title": "Project Gamma", "status": "Not Started", "budget": 5000}
        ])
