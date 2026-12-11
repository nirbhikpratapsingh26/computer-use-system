# Computer-Use Automation System

A system that uses an LLM (Google Gemini) to operate a real browser surface, records successful runs as typed reusable capability artifacts, and replays them deterministically without the model in the decision loop.

**Built for:** interface.ai Engineering Assessment — Assignment A

---

## How It Works

```
Goal + params
     │
     ▼
agent.py          ← LLM-driven discovery (Gemini Vision)
     │ saves
     ▼
artifact.json     ← Typed, versioned capability schema
     │ input to
     ▼
replay.py         ← Deterministic replay (no LLM)
     │ produces
     ▼
replay_result.json + screenshots
```

1. **Agent** takes a screenshot → sends to Gemini → gets a JSON action → Playwright executes it → repeat until goal complete
2. **Artifact** records every step with selector, reasoning, typed inputs/outputs, and a checkpoint
3. **Replay** follows the artifact step-by-step, verifies the checkpoint, and returns structured results
4. **Escalation** — if replay gets stuck, it pauses and hands control to a human operator, then resumes

---

## Setup

### 1. Install Python dependencies
```bash
pip install google-genai playwright python-dotenv Pillow
python -m playwright install chromium
```

### 2. Add your API key
Create a `.env` file in the project root:
```
GEMINI_API_KEY=your-gemini-api-key-here
```
Get a free key at: https://aistudio.google.com

### 3. Set up the fake bank (test surface)
The `fake_bank/` folder contains a local HTML banking portal used as the test target.
No server needed — it runs as local `file://` URLs.

---

## Demo Path

### Step 1 — Run the AI Agent (discovery)
```bash
python src/agent.py
```
Or with explicit arguments:
```bash
python src/agent.py \
  --goal "Login and find savings balance for member 12345" \
  --url  "file:///C:/path/to/fake_bank/login.html"
```

Watch the browser open and the AI click through automatically.

### Step 2 — Replay the artifact (no AI)
```bash
python src/replay.py
```
Or with custom params:
```bash
python src/replay.py \
  --artifact evidence/artifact.json \
  --params '{"member_id": "12345"}'
```

### Step 3 — View the dashboard
Open `dashboard.html` in your browser, or run the React version:
```bash
cd dashboard-react
npm install
npm start
```
Then visit http://localhost:3000

---

## Project Structure

```
computer-use-system/
├── src/
│   ├── agent.py          # LLM-driven discovery agent
│   └── replay.py         # Deterministic replay engine
├── fake_bank/
│   ├── login.html        # Fake bank login page
│   ├── dashboard.html    # Member search page
│   └── member.html       # Member details + balance
├── evidence/
│   ├── artifact.json         # Saved capability artifact
│   ├── agent_discovery.log   # Structured discovery log
│   ├── replay.log            # Structured replay log
│   ├── final_screenshot.png  # Agent run evidence
│   ├── replay_screenshot.png # Replay evidence
│   └── replay_result.json    # Structured replay result
├── dashboard-react/      # React dashboard UI
├── dashboard.html        # Standalone HTML dashboard
├── README.md
├── REPORT.md             # Design write-up
└── .env                  # API key (never committed)
```

---

## Safety

- **Allowlist**: Agent only visits URLs starting with `file:///`, `localhost`, or `127.0.0.1`
- **Redaction**: Passwords and tokens are never written to artifacts or logs
- **Risky actions**: Form submits require explicit operator confirmation
- **Blocked actions**: Download, upload, delete are blocked entirely

---

## AI Model

This project uses **Google Gemini** (`gemini-3.8-flash`) for the discovery agent's vision and reasoning. Gemini was chosen for its multimodal capability (screenshot understanding) and low cost (~$0.002 per step). The model is only used during the discovery run — replay is fully deterministic with no model calls.

---

## Evidence

After running, the `evidence/` folder contains:
- `artifact.json` — the full typed capability artifact
- `agent_discovery.log` — structured log of every step and decision
- `replay.log` — structured replay log with error taxonomy
- `replay_result.json` — structured outcome with outputs, checkpoint result, and errors
- `final_screenshot.png` — final state after agent run
- `replay_screenshot.png` — final state after replay
- `failure_step_N.png` — screenshot at any failed step
