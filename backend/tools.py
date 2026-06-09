from crewai.tools import tool
import pandas as pd
import io
import contextlib

class DataTools:
    
    @tool("Read Dataset Metadata")
    def read_dataset_metadata(file_path: str) -> str:
        """Reads a CSV or Excel file and returns its schema (columns and data types) and the first 5 rows."""
        try:
            if file_path.endswith('.csv'):
                df = pd.read_csv(file_path)
            elif file_path.endswith('.xlsx') or file_path.endswith('.xls'):
                df = pd.read_excel(file_path)
            else:
                return "Unsupported file format. Please provide a CSV or Excel file."
            
            info_buf = io.StringIO()
            df.info(buf=info_buf)
            info_str = info_buf.getvalue()
            
            head_str = df.head().to_string()
            
            return f"Dataset Info:\n{info_str}\n\nFirst 5 rows:\n{head_str}"
        except Exception as e:
            return f"Error reading dataset: {str(e)}"

    @tool("Execute Python Data Script")
    def execute_python_script(code: str) -> str:
        """Executes Python code to clean data or generate plots. Returns the stdout or error message."""
        output = io.StringIO()
        try:
            with contextlib.redirect_stdout(output):
                # Executing in a controlled global namespace
                # In production, we'd want to sandbox this (e.g. using docker containers or restricted envs)
                exec(code, {"pd": pd})
            return output.getvalue() or "Script executed successfully with no output."
        except Exception as e:
            return f"Execution Error: {str(e)}"
