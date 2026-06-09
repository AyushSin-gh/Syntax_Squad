from crewai import Task, Crew, Process
from agents import DataInsightAgents
import pandas as pd
import io

class DataInsightCrew:
    def __init__(self, file_path: str):
        self.file_path = file_path
        self.agents = DataInsightAgents()
        
        # Initialize Agents
        self.manager = self.agents.manager_agent()
        self.planner = self.agents.planner_agent()
        self.analyst = self.agents.analyst_agent()

    def get_dataset_metadata(self):
        """Read schema and first 5 rows in python without LLM tool overhead."""
        try:
            if self.file_path.endswith('.csv'):
                df = pd.read_csv(self.file_path)
            else:
                df = pd.read_excel(self.file_path)
            
            info_buf = io.StringIO()
            df.info(buf=info_buf)
            info_str = info_buf.getvalue()
            head_str = df.head().to_string()
            return f"Dataset Info:\n{info_str}\n\nFirst 5 rows:\n{head_str}"
        except Exception as e:
            return f"Error reading dataset: {str(e)}"

    def create_tasks(self):
        metadata = self.get_dataset_metadata()

        # 1. Planning Task
        plan_task = Task(
            description=f'Analyze the following dataset metadata and schema:\n\n{metadata}\n\nWhat are the most interesting columns? Create a brief summary of what key business insights we should look for.',
            expected_output='A brief summary of the dataset schema, interesting columns, and what key business insights we should look for.',
            agent=self.planner
        )

        # 2. Analysis Task
        analysis_task = Task(
            description=f'Based on the planner\'s findings for the dataset:\n\n{metadata}\n\nProvide a deep statistical analysis, noting key trends, anomalies, and actionable business insights. Ensure the output is formatted as clean Markdown without any conversational filler.',
            expected_output='A comprehensive data analysis report in raw Markdown format.',
            agent=self.analyst
        )

        return [plan_task, analysis_task]

    def run(self):
        tasks = self.create_tasks()
        
        crew = Crew(
            agents=[self.planner, self.analyst],
            tasks=tasks,
            process=Process.sequential,
            manager_agent=self.manager,
            verbose=True,
            max_rpm=3
        )

        result = crew.kickoff()
        return result
