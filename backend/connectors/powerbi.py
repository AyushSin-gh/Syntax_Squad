from . import BaseConnector
import pandas as pd
from typing import Dict, Any

class PowerBIConnector(BaseConnector):
    def fetch_data(self, config: Dict[str, Any]) -> pd.DataFrame:
        """
        Stub for fetching data from Power BI REST API.
        Expected config:
        - dataset_id: Power BI dataset ID
        - access_token: OAuth token
        """
        return pd.DataFrame([
            {"region": "North", "sales": 50000, "target": 45000},
            {"region": "South", "sales": 60000, "target": 65000},
            {"region": "East", "sales": 45000, "target": 40000},
            {"region": "West", "sales": 70000, "target": 75000}
        ])
