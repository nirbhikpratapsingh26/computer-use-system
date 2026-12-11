# REPORT.md — Computer-Use Automation System

---

## 1. Architecture

The system is a three-layer pipeline:

```
Caller (goal + params)
        │
        ▼
┌───────────────────┐
│   agent.py        │  LLM-driven discovery
│   observe→decide→act loop   │
│   Screenshot → Gemini → JSON action → Playwright
└───────┬───────────┘
        │ saves
        ▼
┌───────────────────┐
│   artifact.json   │  Typed, versioned capability schema
└───────┬───────────┘
        │ input to
        ▼
┌───────────────────┐
│   replay.py       │  Deterministic execution — no LLM
│   locator → retry → escalate → verify checkpoint
└───────────────────┘
```

**Key decisions:**

- **Screenshot + coordinates over DOM** — The LLM receives a full-page screenshot and returns a CSS selector. This keeps the approach surface-agnostic: the same loop works on legacy framesets, deeply nested tables, or any surface where test IDs are absent. DOM-only approaches would fail on the iframes and table layouts described in the brief.
- **Gemini Flash** — Chosen for its vision capability and low cost. Each discovery step costs ~$0.002; a 15-step run costs under $0.05.
- **Playwright** — Chosen over Selenium for its async API, reliable auto-waiting, and built-in network interception (useful for future auth-token capture).
- **Single-process, synchronous replay** — Simpler is correct here. Queueing infrastructure is not needed for this slice; the seam (artifact → replay engine) is designed so a queue adapter can wrap `replay()` without changing it.

**Trade-off:** CSS selectors returned by the LLM can be fragile on pages without stable IDs. The replay engine mitigates this with a fallback locator chain and human escalation on repeated failure.

---

## 2. Artifact Schema

```json
{
  "version": "1.1",
  "goal": "Login ... and read savings balance",
  "start_url": "file:///...fake_bank/login.html",
  "input_params": {
    "username":  "string",
    "member_id": "string"
  },
  "steps": [
    {
      "step": 1,
      "action": "type",
      "selector": "#username",
      "locator_reasoning": "ID selector — most stable; unique on page",
      "text": "{username}",
      "reason": "Fill the username field with the caller-supplied credential"
    }
  ],
  "outputs": {
    "savings_balance": "$8,450.75"
  },
  "success_condition": "outputs['savings_balance'] starts with '$'",
  "checkpoint": {
    "selector": "#savings-balance",
    "expected_contains": "$"
  },
  "success": true,
  "created_at": "2026-12-11T...",
  "model": "gemini-3.8-flash"
}
```

**Why this shape:**

- `input_params` declares the *typed contract* for callers — member ID, username — without baking concrete values into the artifact. Replay substitutes `{member_id}` at runtime, so the same artifact works across invocations and tenants.
- `locator_reasoning` is recorded per step so a human reviewer can audit whether the selector choice is robust or brittle.
- `outputs` gives callers a typed return value (not just a log line). The balance is returned as a string; a production schema would add a `currency` field and a numeric `amount`.
- `checkpoint` separates *verification* from *execution* — the replay engine asserts the checkpoint independently of whether the final click succeeded, distinguishing "step ran" from "goal achieved."
- Passwords are **redacted** before writing: `_redact()` replaces any key matching `password|token|secret|credential|ssn|dob` with `***REDACTED***`.
- `version` enables forward-compatible schema migration without breaking existing replays.

---

## 3. Determinism & Error Handling

**Locator strategy:** The replay engine tries the recorded selector first, then a quote-normalised variant, before escalating. In a fuller implementation the fallback chain would include `aria-label`, `placeholder`, and visible-text matchers.

**Wait strategy:** Playwright's `wait_for(state="visible")` replaces fixed `sleep` calls, making replay resilient to transient slowness without an arbitrary timeout.

**Error taxonomy (three tiers):**

| Tier | Class | Examples | Response |
|---|---|---|---|
| Business outcome | `BusinessOutcome` | "Member not found", "Insufficient balance" | Return structured result to caller — not an error |
| Recoverable | `RecoverableError` / `PWTimeout` | Slow load, known interstitial dialog | Retry up to `max_retries`, then escalate to human |
| Hard failure | `HardFailure` | Element gone, navigation left allowlist | Stop immediately, save screenshot, surface diagnostic |

The result envelope (`replay_result.json`) carries `outcome`, `steps_completed`, `outputs`, `errors` (with step number and screenshot path), `checkpoint`, and `human_actions`. Callers can distinguish success from a business outcome without parsing log text.

---

## 4. Heterogeneity & Multi-tenant

**Surface abstraction seam:**

The artifact schema is surface-agnostic. Each step records an `action` (click, type, extract, navigate) and a `selector`. The replay engine's `find_element()` function is the only place that knows how to locate a control. Extending to:

- **Legacy web (framesets, table layouts):** Add a `frame` field to the step schema; `find_element()` resolves the frame context before the selector. No other layer changes.
- **Desktop apps (Win32/UWP):** Replace `find_element()` with a `pywinauto` or `accessibility-tree` backend. The artifact schema, replay loop, checkpoint verification, and escalation path are unchanged — only the locator backend swaps.

The `action` vocabulary (click, type, extract, navigate) maps to both web and desktop idioms. This is the deliberate seam between *what the flow does* and *how the surface is driven*.

**Multi-tenant reuse:**

Today the artifact stores concrete selectors. For multi-tenant reuse:

1. **Parameterise routes:** Normalise `/member/12345` → `/member/{member_id}` in `start_url` and in `navigate` steps (canonicalisation stretch goal).
2. **Per-tenant overrides:** Store a base artifact plus a thin `overrides.json` per tenant (different selector for the balance field, different login path). The replay engine merges them at load time. This avoids re-recording from scratch for every institution running the same vendor product.
3. **Drift detection:** Re-run the checkpoint assertion on a schedule. A failing checkpoint signals that the UI has drifted and the artifact needs review — not a full re-recording.

---

## 5. Escalation & Handoff

**Stuck detection:** Any step that raises `PWTimeout` or `RecoverableError` after `max_retries` exhausted is treated as a stuck state.

**Intervention request:** `escalate_to_human()` logs a structured block containing: capability name, step number, action, selector, failure reason, and current URL. It also saves a screenshot at `evidence/escalation_step_N.png`. In production this payload would POST to an operator console (Slack, PagerDuty, or a bespoke UI) rather than blocking on `input()`.

**Control transfer:** The automation holds the live browser session open (Playwright context is not closed). The human operates the same session through the visible browser window. When done, they press ENTER — control returns and replay continues from the next step.

**What the human did is recorded:** `result["human_actions"]` captures the step number, failure reason, and timestamp for each escalation. A production operator console would additionally record the DOM mutations the human made (via MutationObserver), appending them to the artifact as a `human_patch` for future automatic replay.

**Scope note:** The `input()` call is a deliberate stub at a clean seam. The handoff *mechanism* (session preservation, resume signal, action recording) is real and correct. The operator UI surface is mocked; a production build would replace `escalate_to_human()` with a WebSocket-based console without touching any other layer.

---

## 6. Safety

**Allowlist:** `ALLOWED_URL_PREFIXES` is checked before the first navigation and again after every `navigate` action. Any URL that leaves the allowlist stops the run immediately.

**Action policy:**
- `SAFE_ACTIONS` = click, type, navigate, extract, done — executed without confirmation.
- `RISKY_ACTIONS` = submit — pauses and requires explicit operator confirmation (`y`/`N`).
- `BLOCKED_ACTIONS` = download, upload, delete — silently skipped and logged.

**PII / credential redaction:** `_redact()` walks the step list before writing the artifact and replaces any value whose *key* matches a sensitive-field pattern (`password`, `token`, `secret`, `credential`, `ssn`, `dob`) with `***REDACTED***`. Passwords are therefore never persisted in the artifact or any log file.

**Limits:** The current allowlist is a prefix match; a production deployment would use a domain + path allowlist with regex. The `RISKY_ACTIONS` set is manually curated; a production system would classify actions by their HTTP method (POST/DELETE = risky) and by whether the target element is a destructive control (detected from ARIA role or label text).

---

## 7. Cuts

**What was deliberately left out and why:**

| Cut | Reason | Next steps |
|---|---|---|
| Operator console UI | Out of scope per brief; `escalate_to_human()` is the real seam | Build a WebSocket console that receives the escalation payload and streams DOM events back |
| Desktop surface | Only web implemented; seam is designed | Add `pywinauto` / accessibility-tree locator backend behind the same `find_element()` interface |
| Multi-tenant artifact storage | No database wired up | Add a thin artifact registry (SQLite or S3) with tenant-namespaced keys |
| Confidence / approval gating | Not implemented | Score artifacts by replay pass-rate; gate unattended replay on `approved` state |
| Canonicalisation | Routes not normalised | Add a post-processing pass that replaces concrete IDs with `{param}` placeholders |
| Test suite | No automated tests | Add pytest fixtures that replay the artifact against the fake bank and assert outputs |
| Auth-token capture | Credentials re-entered on each run | Intercept the network response, extract the session token, and store it encrypted for replay |
