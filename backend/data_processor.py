"""
data_processor.py — Standalone data cleaning and analysis engine.

This module runs the deterministic (non-LLM) data pipeline:
  1. Load CSV/Excel
  2. Auto-clean using heuristics
  3. Compute summary statistics
  4. Generate chart configurations for the frontend (Plotly JSON)

The multi-agent crew handles the *intelligent* analysis, while
this module provides the fast, structured data for the UI.
"""

import pandas as pd
import numpy as np
import json
import os


def load_dataframe(file_path: str) -> pd.DataFrame:
    """Load a CSV or Excel file into a Pandas DataFrame."""
    ext = os.path.splitext(file_path)[1].lower()
    if ext == '.csv':
        return pd.read_csv(file_path, low_memory=False)
    elif ext in ('.xlsx', '.xls'):
        return pd.read_excel(file_path)
    else:
        raise ValueError(f"Unsupported file format: {ext}")


def auto_clean(df: pd.DataFrame) -> dict:
    """
    Apply general heuristic cleaning:
      - Drop fully empty rows/columns
      - Remove exact duplicate rows
      - Impute missing numeric values with column median
      - Impute missing categorical values with column mode
      - Attempt datetime conversion on object columns
      - Standardize column names (lowercase, underscores)
    Returns a dict with the cleaned df and a cleaning report.
    """
    report = {
        "original_shape": list(df.shape),
        "actions": [],
    }

    # 1. Standardize column names
    original_cols = list(df.columns)
    df.columns = (
        df.columns.str.strip()
        .str.lower()
        .str.replace(r'[^\w]+', '_', regex=True)
        .str.strip('_')
    )
    renamed = sum(1 for a, b in zip(original_cols, df.columns) if a != b)
    if renamed:
        report["actions"].append(f"Standardized {renamed} column names")

    # 2. Drop fully empty rows and columns
    empty_rows = df.isna().all(axis=1).sum()
    empty_cols = df.isna().all(axis=0).sum()
    df = df.dropna(how='all').dropna(axis=1, how='all')
    if empty_rows:
        report["actions"].append(f"Dropped {int(empty_rows)} fully empty rows")
    if empty_cols:
        report["actions"].append(f"Dropped {int(empty_cols)} fully empty columns")

    # 3. Remove duplicate rows
    dupes = df.duplicated().sum()
    if dupes:
        df = df.drop_duplicates()
        report["actions"].append(f"Removed {int(dupes)} duplicate rows")

    # 4. Handle missing values
    missing_before = int(df.isna().sum().sum())
    for col in df.columns:
        if df[col].isna().sum() == 0:
            continue

        if pd.api.types.is_numeric_dtype(df[col]):
            median_val = df[col].median()
            df[col] = df[col].fillna(median_val)
        else:
            mode_val = df[col].mode()
            if len(mode_val) > 0:
                df[col] = df[col].fillna(mode_val.iloc[0])

    missing_after = int(df.isna().sum().sum())
    imputed = missing_before - missing_after
    if imputed:
        report["actions"].append(f"Imputed {imputed} missing values (median for numeric, mode for categorical)")

    # 5. Attempt datetime conversion
    for col in df.select_dtypes(include=['object']).columns:
        try:
            converted = pd.to_datetime(df[col], infer_datetime_format=True, errors='coerce')
            if converted.notna().sum() > len(df) * 0.5:
                df[col] = converted
                report["actions"].append(f"Converted '{col}' to datetime")
        except Exception:
            pass

    # 6. Optimize numeric types
    for col in df.select_dtypes(include=['float64']).columns:
        if (df[col] == df[col].astype('int64', errors='ignore')).all():
            try:
                df[col] = df[col].astype('int64')
                report["actions"].append(f"Downcast '{col}' from float to int")
            except (ValueError, TypeError):
                pass

    report["cleaned_shape"] = list(df.shape)
    report["missing_remaining"] = int(df.isna().sum().sum())

    return {"dataframe": df, "report": report}


def compute_statistics(df: pd.DataFrame) -> dict:
    """Compute summary statistics for all columns."""
    stats = {
        "total_rows": len(df),
        "total_columns": len(df.columns),
        "memory_usage_mb": round(df.memory_usage(deep=True).sum() / (1024 * 1024), 2),
        "columns": {},
    }

    for col in df.columns:
        col_stats = {
            "dtype": str(df[col].dtype),
            "non_null_count": int(df[col].notna().sum()),
            "null_count": int(df[col].isna().sum()),
            "unique_count": int(df[col].nunique()),
        }

        if pd.api.types.is_numeric_dtype(df[col]):
            desc = df[col].describe()
            col_stats.update({
                "mean": round(float(desc.get("mean", 0)), 4),
                "std": round(float(desc.get("std", 0)), 4),
                "min": float(desc.get("min", 0)),
                "max": float(desc.get("max", 0)),
                "median": float(df[col].median()),
                "q25": float(desc.get("25%", 0)),
                "q75": float(desc.get("75%", 0)),
            })

        stats["columns"][col] = col_stats

    return stats


def generate_chart_configs(df: pd.DataFrame) -> list:
    """
    Auto-generate Plotly chart configurations based on column types.
    Returns a list of chart config dicts ready for react-plotly.
    """
    charts = []
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    categorical_cols = df.select_dtypes(include=['object', 'category']).columns.tolist()

    # 1. Distribution histograms for first 4 numeric columns
    for col in numeric_cols[:4]:
        charts.append({
            "id": f"histogram_{col}",
            "title": f"Distribution of {col}",
            "type": "histogram",
            "data": [{
                "x": df[col].dropna().tolist()[:5000],  # Limit for performance
                "type": "histogram",
                "marker": {"color": "rgba(99, 102, 241, 0.7)", "line": {"color": "rgba(99, 102, 241, 1)", "width": 1}},
                "nbinsx": 30,
            }],
            "layout": {
                "paper_bgcolor": "rgba(0,0,0,0)",
                "plot_bgcolor": "rgba(0,0,0,0)",
                "font": {"color": "#94a3b8", "family": "Inter"},
                "xaxis": {"title": col, "gridcolor": "rgba(255,255,255,0.06)"},
                "yaxis": {"title": "Count", "gridcolor": "rgba(255,255,255,0.06)"},
                "margin": {"l": 50, "r": 20, "t": 30, "b": 50},
            }
        })

    # 2. Scatter plot (first two numeric columns)
    if len(numeric_cols) >= 2:
        x_col, y_col = numeric_cols[0], numeric_cols[1]
        charts.append({
            "id": f"scatter_{x_col}_{y_col}",
            "title": f"{x_col} vs {y_col}",
            "type": "scatter",
            "data": [{
                "x": df[x_col].dropna().tolist()[:3000],
                "y": df[y_col].dropna().tolist()[:3000],
                "type": "scattergl",
                "mode": "markers",
                "marker": {"color": "rgba(139, 92, 246, 0.5)", "size": 5},
            }],
            "layout": {
                "paper_bgcolor": "rgba(0,0,0,0)",
                "plot_bgcolor": "rgba(0,0,0,0)",
                "font": {"color": "#94a3b8", "family": "Inter"},
                "xaxis": {"title": x_col, "gridcolor": "rgba(255,255,255,0.06)"},
                "yaxis": {"title": y_col, "gridcolor": "rgba(255,255,255,0.06)"},
                "margin": {"l": 50, "r": 20, "t": 30, "b": 50},
            }
        })

    # 3. Correlation heatmap (all numeric columns)
    if len(numeric_cols) >= 2:
        corr = df[numeric_cols].corr()
        charts.append({
            "id": "correlation_heatmap",
            "title": "Correlation Matrix",
            "type": "heatmap",
            "data": [{
                "z": corr.values.tolist(),
                "x": corr.columns.tolist(),
                "y": corr.index.tolist(),
                "type": "heatmap",
                "colorscale": [
                    [0, "#6366f1"],
                    [0.5, "#0a0e1a"],
                    [1, "#10b981"],
                ],
                "zmin": -1,
                "zmax": 1,
            }],
            "layout": {
                "paper_bgcolor": "rgba(0,0,0,0)",
                "plot_bgcolor": "rgba(0,0,0,0)",
                "font": {"color": "#94a3b8", "family": "Inter"},
                "margin": {"l": 80, "r": 20, "t": 30, "b": 80},
            }
        })

    # 4. Bar chart for top categories (first categorical column)
    if categorical_cols:
        cat_col = categorical_cols[0]
        value_counts = df[cat_col].value_counts().head(15)
        charts.append({
            "id": f"bar_{cat_col}",
            "title": f"Top Values: {cat_col}",
            "type": "bar",
            "data": [{
                "x": value_counts.index.tolist(),
                "y": value_counts.values.tolist(),
                "type": "bar",
                "marker": {
                    "color": value_counts.values.tolist(),
                    "colorscale": [[0, "#6366f1"], [1, "#a855f7"]],
                },
            }],
            "layout": {
                "paper_bgcolor": "rgba(0,0,0,0)",
                "plot_bgcolor": "rgba(0,0,0,0)",
                "font": {"color": "#94a3b8", "family": "Inter"},
                "xaxis": {"title": cat_col, "gridcolor": "rgba(255,255,255,0.06)"},
                "yaxis": {"title": "Count", "gridcolor": "rgba(255,255,255,0.06)"},
                "margin": {"l": 50, "r": 20, "t": 30, "b": 80},
            }
        })

    # 5. Box plots for numeric columns
    if numeric_cols:
        box_data = []
        for col in numeric_cols[:6]:
            box_data.append({
                "y": df[col].dropna().tolist()[:3000],
                "type": "box",
                "name": col,
                "marker": {"color": "rgba(99, 102, 241, 0.7)"},
            })
        charts.append({
            "id": "box_plots",
            "title": "Numeric Column Distributions (Box Plots)",
            "type": "box",
            "data": box_data,
            "layout": {
                "paper_bgcolor": "rgba(0,0,0,0)",
                "plot_bgcolor": "rgba(0,0,0,0)",
                "font": {"color": "#94a3b8", "family": "Inter"},
                "yaxis": {"gridcolor": "rgba(255,255,255,0.06)"},
                "margin": {"l": 50, "r": 20, "t": 30, "b": 50},
                "showlegend": False,
            }
        })

    return charts


from groq import Groq

def apply_custom_rules(df: pd.DataFrame, rules: str, report: dict) -> pd.DataFrame:
    """Uses LLM to write and execute pandas code based on user's custom instructions."""
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        report["actions"].append("Skipped custom rules: GROQ_API_KEY not found.")
        return df

    client = Groq(api_key=api_key)
    prompt = f"""You are a data processing assistant. You have a pandas DataFrame `df`.
The columns are: {list(df.columns)}.
The user wants to apply these custom rules: "{rules}"

Write EXACTLY and ONLY valid Python code using pandas that applies these rules.
Assume `df` and `pd` are already imported. Modify `df` in place or reassign it to the variable `df`.
Do NOT include markdown, backticks, or explanations. JUST CODE.
"""
    try:
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1
        )
        code = response.choices[0].message.content.strip()
        if code.startswith('```python'):
            code = code.split('```python')[1].split('```')[0].strip()
        elif code.startswith('```'):
            code = code.split('```')[1].split('```')[0].strip()
            
        local_vars = {"df": df.copy(), "pd": pd, "np": np}
        exec(code, {}, local_vars)
        
        report["actions"].append(f"Applied custom rules: {rules}")
        return local_vars["df"]
    except Exception as e:
        report["actions"].append(f"Failed to apply custom rules: {str(e)}")
        return df


def process_dataset(file_path: str, custom_rules: str = None) -> dict:
    """
    Full pipeline: load → clean → custom rules → stats → charts → preview.
    Returns a structured dict for the frontend.
    """
    # Load
    df = load_dataframe(file_path)

    # Clean
    clean_result = auto_clean(df)
    cleaned_df = clean_result["dataframe"]
    cleaning_report = clean_result["report"]

    # Apply custom rules if provided
    if custom_rules and custom_rules.strip():
        cleaned_df = apply_custom_rules(cleaned_df, custom_rules.strip(), cleaning_report)

    # Save cleaned file
    cleaned_path = file_path.rsplit('.', 1)[0] + '_cleaned.csv'
    cleaned_df.to_csv(cleaned_path, index=False)

    # Statistics
    stats = compute_statistics(cleaned_df)

    # Chart configs
    charts = generate_chart_configs(cleaned_df)

    # Data preview (first 100 rows)
    preview_cols = cleaned_df.columns.tolist()
    preview_rows = []
    for _, row in cleaned_df.head(100).iterrows():
        preview_rows.append({
            col: (None if pd.isna(val) else
                  val.isoformat() if hasattr(val, 'isoformat') else
                  val)
            for col, val in row.items()
        })

    return {
        "cleaning_report": cleaning_report,
        "statistics": stats,
        "charts": charts,
        "preview": {
            "columns": preview_cols,
            "rows": preview_rows,
        },
        "cleaned_file_path": cleaned_path,
    }
