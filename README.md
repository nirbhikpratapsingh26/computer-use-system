\# Computer-Use Automation System



A system that uses AI to automate browser tasks, records them as reusable artifacts, and replays them deterministically.



\## Setup



\### 1. Install dependencies

pip install anthropic playwright python-dotenv

python -m playwright install chromium



\### 2. Add your API key

Create a .env file in the root folder:

ANTHROPIC\_API\_KEY=your-key-here



\### 3. Run the AI Agent

python src/agent.py



\### 4. Replay the recorded artifact

python src/replay.py



\## How It Works



1\. Agent Run - AI opens browser, looks at screen, clicks and types to complete the goal

2\. Artifact Saved - Steps are saved to evidence/artifact.json

3\. Replay - Artifact is replayed without AI, just following the saved steps

4\. Human Escalation - If stuck, human can take over and press Enter to resume



\## Project Structure



computer-use-system/

&#x20; fake\_bank/        - Test website

&#x20; src/

&#x20;   agent.py        - AI agent code

&#x20;   replay.py       - Replay engine

&#x20; evidence/         - Screenshots and logs

&#x20; README.md

&#x20; REPORT.md



\## Demo Path



Step 1 - Run agent:

python src/agent.py



Step 2 - Replay artifact:

python src/replay.py

