import { Check, Loader, Brain, Code2, FlaskConical, BarChart3, ShieldCheck, CheckCircle2 } from 'lucide-react';

const AGENT_STEPS = [
  {
    name: 'Manager Agent',
    desc: 'Orchestrating the workflow and delegating tasks...',
    icon: Brain,
  },
  {
    name: 'Planner Agent',
    desc: 'Analyzing dataset schema and planning the cleaning strategy...',
    icon: FlaskConical,
  },
  {
    name: 'Coder Agent',
    desc: 'Writing and executing Pandas cleaning scripts...',
    icon: Code2,
  },
  {
    name: 'Tester Agent',
    desc: 'Validating the cleaned output for errors...',
    icon: ShieldCheck,
  },
  {
    name: 'Analyst Agent',
    desc: 'Extracting deep insights (this may take 1-3 minutes)...',
    icon: BarChart3,
  },
];

export default function ProcessingStatus({ status, currentStep }) {
  // currentStep: -1 = not started, 0-4 = active agent, 5 = all done
  const progressPercent = currentStep < 0 ? 0 : Math.min(((currentStep + 1) / AGENT_STEPS.length) * 100, 100);

  return (
    <div className="status-panel" id="processing-status">
      <div className="status-panel__header">
        {currentStep < AGENT_STEPS.length ? (
          <div className="spinner" />
        ) : (
          <CheckCircle2 size={20} className="status-panel__complete-icon" />
        )}
        <h3 className="status-panel__title">
          {currentStep >= AGENT_STEPS.length ? 'Processing Complete' : 'Multi-Agent Workflow Active'}
        </h3>
      </div>

      <div className="status-steps">
        {AGENT_STEPS.map((step, index) => {
          let stepState = 'pending';
          if (index < currentStep) stepState = 'completed';
          else if (index === currentStep) stepState = 'active';

          const IconComponent = step.icon;

          return (
            <div
              key={index}
              className={`status-step status-step--${stepState}`}
              id={`agent-step-${index}`}
            >
              <div className={`status-step__indicator status-step__indicator--${stepState}`}>
                {stepState === 'completed' ? (
                  <Check size={16} />
                ) : stepState === 'active' ? (
                  <Loader size={16} className="spinner" style={{ border: 'none', width: 'auto', height: 'auto' }} />
                ) : (
                  <IconComponent size={14} />
                )}
              </div>
              <div className="status-step__content">
                <div className="status-step__name">{step.name}</div>
                <div className="status-step__desc">{step.desc}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="progress-bar">
        <div
          className="progress-bar__fill"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}
