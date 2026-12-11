\# Report



\## 1. Architecture

The system has 3 main parts:

\- Agent: AI looks at browser screenshots and decides what to click

\- Artifact: Saves the steps as a JSON file after success

\- Replay: Re-runs the saved steps without AI



\## 2. Artifact Schema

The artifact.json file contains:

\- goal: what the agent was trying to do

\- steps: list of actions (click, type, navigate)

\- version: version number

\- start\_url: where to begin



\## 3. Determinism and Error Handling

Replay uses CSS selectors to find elements.

If a step fails, it asks a human to help.

Results are saved as success or failure with details.



\## 4. Heterogeneity and Multi-tenant

The artifact schema is designed to work on any website.

Each tenant can have their own artifact file.

Selectors can be updated per tenant if needed.



\## 5. Escalation and Handoff

If the replay gets stuck, it pauses and prints a message.

The human takes over in the browser manually.

After fixing, human presses Enter to resume.



\## 6. Safety

Only URLs in the allowlist are permitted.

No passwords or personal data are saved in artifacts.

Risky actions require confirmation.



\## 7. Cuts

Due to time limits, the following were not built:

\- Real bank system integration

\- Multi-tenant dashboard

\- Operator console UI

Next steps would be adding these features.

