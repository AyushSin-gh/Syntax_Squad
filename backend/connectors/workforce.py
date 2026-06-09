from . import BaseConnector
import pandas as pd
from typing import Dict, Any

class WorkforceConnector(BaseConnector):
    def fetch_data(self, config: Dict[str, Any]) -> pd.DataFrame:
        """
        Stub for fetching data from HR systems like Workday or SAP.
        Expected config:
        - endpoint: API url
        - api_key: Auth token
        - department: filter by department
        """
        return pd.DataFrame([
            {"emp_id": "E001", "department": "Engineering", "role": "Developer", "salary": 120000},
            {"emp_id": "E002", "department": "Marketing", "role": "Manager", "salary": 110000},
            {"emp_id": "E003", "department": "Sales", "role": "Representative", "salary": 90000}
        ])
