import os
from crewai import Agent, LLM
import litellm
import time

# Monkey-patch litellm.completion to remove 'cache_breakpoint' and handle RateLimits
original_completion = litellm.completion
def patched_completion(*args, **kwargs):
    if 'messages' in kwargs:
        for msg in kwargs['messages']:
            msg.pop('cache_breakpoint', None)
            
    # Add auto-retry logic with backoff for Groq RateLimits
    retries = 0
    while retries < 5:
        try:
            return original_completion(*args, **kwargs)
        except litellm.exceptions.RateLimitError as e:
            retries += 1
            print(f"[Rate Limit] Retrying in 15s... (Attempt {retries}/5)")
            time.sleep(15)
    return original_completion(*args, **kwargs)

litellm.completion = patched_completion

def get_llm():
    groq_api_key = os.getenv("GROQ_API_KEY", "dummy_key")
    return LLM(
        model="groq/llama-3.3-70b-versatile",
        api_key=groq_api_key,
        temperature=0.3
    )

class DataInsightAgents:
    def __init__(self):
        self.llm = get_llm()

    def manager_agent(self):
        return Agent(
            role='Data Project Manager',
            goal='Oversee the data analysis workflow, delegate tasks efficiently, and synthesize the final insights report for the user.',
            backstory='An experienced data project manager who ensures datasets are cleaned and analyzed correctly.',
            verbose=True,
            allow_delegation=True,
            llm=self.llm
        )

    def planner_agent(self):
        return Agent(
            role='Data Processing Planner',
            goal='Analyze dataset schema and user requirements to plan out the step-by-step cleaning and visualization strategy.',
            backstory='A brilliant architect of data pipelines. You define exactly what steps the Coder must take.',
            verbose=True,
            allow_delegation=False,
            llm=self.llm
        )

    def coder_agent(self):
        return Agent(
            role='Senior Data Engineer / Python Coder',
            goal='Write robust Python code using Pandas and Plotly to execute the data cleaning and visualization plan.',
            backstory='An expert Python developer specializing in Pandas and data manipulation. You execute plans flawlessly.',
            verbose=True,
            allow_delegation=False,
            llm=self.llm
        )

    def analyst_agent(self):
        return Agent(
            role='Senior Data Analyst',
            goal='Review processed data to extract key statistical summaries, trends, and business insights.',
            backstory='A meticulous analyst who finds hidden patterns in data and explains them simply to stakeholders.',
            verbose=True,
            allow_delegation=False,
            llm=self.llm
        )

    def tester_agent(self):
        return Agent(
            role='QA & Code Tester',
            goal='Validate the generated code, check for errors in the cleaning pipeline, and ensure the final output is robust.',
            backstory='A strict QA engineer who never lets a bug pass to production.',
            verbose=True,
            allow_delegation=False,
            llm=self.llm
        )
