from abc import ABC, abstractmethod
import pandas as pd
from typing import Dict, Any

class BaseConnector(ABC):
    """Base class for all data connectors."""
    
    @abstractmethod
    def fetch_data(self, config: Dict[str, Any]) -> pd.DataFrame:
        """
        Fetch data from the source and return as a Pandas DataFrame.
        """
        pass

def get_connector(source_type: str) -> BaseConnector:
    """Factory method to get the appropriate connector."""
    if source_type == 'lms':
        from .lms import LMSConnector
        return LMSConnector()
    elif source_type == 'sharepoint':
        from .sharepoint import SharePointConnector
        return SharePointConnector()
    elif source_type == 'powerbi':
        from .powerbi import PowerBIConnector
        return PowerBIConnector()
    elif source_type == 'workforce':
        from .workforce import WorkforceConnector
        return WorkforceConnector()
    else:
        raise ValueError(f"Unknown source type: {source_type}")
