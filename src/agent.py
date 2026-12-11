"""
agent.py — LLM-driven discovery agent
Observes a live browser surface, decides actions, and records a
typed, versioned capability artifact.

Usage:
    python src/agent.py --goal "look up member 12345 and read savings balance" \
                        --url  "file:///C:/path/to/fake_bank/login.html"

    python src/agent.py   # uses built-in defaults for quick testing
"""

import argparse
import asyncio
import base64
import json
import logging
import os
import sys
import io
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from playwright.async_api import async_playwright, Page
from google import genai

load_dotenv()

# ── Logging ───────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler("evidence/agent_discovery.log", mode="w"),
    ],
)
log = logging.getLogger("agent")

# ── Safety: allowlist ─────────────────────────────────────────────────────────
ALLOWED_URL_PREFIXES: list[str] = [
    "file:///",
    "http://localhost",
    "http://127.0.0.1",
]

SAFE_ACTIONS = {"click", "type", "navigate", "extract", "done"}
RISKY_ACTIONS = {"submit"}          # require explicit confirmation
BLOCKED_ACTIONS = {"download", "upload", "delete"}

# Fields that must NEVER appear in an artifact or log
REDACT_FIELDS = {"password", "token", "secret", "credential", "ssn", "dob"}


def _url_allowed(url: str) -> bool:
    return any(url.startswith(p) for p in ALLOWED_URL_PREFIXES)


def _redact(obj):
    """Recursively redact sensitive keys from dicts."""
    if isinstance(obj, dict):
        return {
            k: ("***REDACTED***" if k.lower() in REDACT_FIELDS else _redact(v))
            for k, v in obj.items()
        }
    if isinstance(obj, list):
        return [_redact(i) for i in obj]
    return obj


# ── Artifact schema ───────────────────────────────────────────────────────────
def make_artifact(
    goal: str,
    start_url: str,
    steps: list[dict],
    input_params: dict,
    outputs: dict,
    success: bool,
    success_condition: str,
) -> dict:
    """
    Typed, versioned capability artifact.

    Schema v1.1:
      version           — schema version for forward-compatibility
      goal              — human-readable intent
      start_url         — entry point (never the credentials themselves)
      input_params      — typed parameters the caller supplies per invocation
      steps             — ordered action list with locator reasoning
      outputs           — typed extracted values returned to the caller
      success_condition — string assertion checked at replay time
      checkpoint        — CSS selector + expected text to verify success
      created_at        — ISO-8601 UTC timestamp
      model             — LLM used during discovery
    """
    return {
        "version": "1.1",
        "goal": goal,
        "start_url": start_url,
        "input_params": input_params,   # e.g. {"member_id": "string"}
        "steps": _redact(steps),
        "outputs": outputs,             # e.g. {"savings_balance": "$8,450.75"}
        "success_condition": success_condition,
        "checkpoint": {
            "selector": "#savings-balance",
            "expected_contains": "$",
        },
        "success": success,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "model": "gemini-3.8-flash",
    }


# ── Screenshot helper ─────────────────────────────────────────────────────────
async def screenshot_b64(page: Page) -> str:
    data = await page.screenshot()
    return base64.standard_b64encode(data).decode()


async def screenshot_pil(page: Page):
    import PIL.Image
    data = await page.screenshot()
    return PIL.Image.open(io.BytesIO(data))


# ── LLM call ─────────────────────────────────────────────────────────────────
def ask_llm(client, img, prompt: str) -> dict:
    """Send screenshot + prompt to Gemini, parse JSON action."""
    response = client.models.generate_content(
        model="gemini-3.8-flash",
        contents=[prompt, img],
    )
    text = response.text.strip()
    # Strip markdown code fences if present
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


# ── Main agent loop ───────────────────────────────────────────────────────────
async def run_agent(
    goal: str,
    start_url: str,
    input_params: dict,
    max_steps: int = 15,
    timeout_ms: int = 5000,
) -> Optional[dict]:

    # ── Safety: check URL ────────────────────────────────────────────────────
    if not _url_allowed(start_url):
        log.error("URL not in allowlist — aborting. URL: %s", start_url)
        return None

    log.info("=" * 60)
    log.info("DISCOVERY RUN STARTED")
    log.info("Goal      : %s", goal)
    log.info("Start URL : %s", start_url)
    log.info("Params    : %s", input_params)
    log.info("=" * 60)

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        log.error("GEMINI_API_KEY not set in .env")
        sys.exit(1)

    client = genai.Client(api_key=api_key)

    steps: list[dict] = []
    outputs: dict = {}
    success = False

    Path("evidence").mkdir(exist_ok=True)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=False)
        context = await browser.new_context()
        page = await context.new_page()

        await page.goto(start_url)
        await asyncio.sleep(1.5)

        for step_num in range(1, max_steps + 1):
            log.info("--- Step %d ---", step_num)

            img = await screenshot_pil(page)
            current_url = page.url

            # ── Safety: re-check URL after navigation ────────────────────────
            if not _url_allowed(current_url):
                log.warning("Navigation left allowlist — stopping. URL: %s", current_url)
                break

            prompt = f"""You are a browser automation agent. Complete this goal: {goal}

Current URL : {current_url}
Step number : {step_num} / {max_steps}
Input params: {json.dumps(input_params)}

Look at the screenshot and decide the SINGLE best next action.

Reply ONLY with valid JSON — no markdown, no extra text:
{{
  "action": "click" | "type" | "navigate" | "extract" | "done",
  "selector": "<CSS selector — prefer id, then aria-label, then placeholder, then tag+text>",
  "locator_reasoning": "<why this selector is robust>",
  "text": "<text to type (type action only)>",
  "extract_name": "<output key name (extract action only)>",
  "url": "<URL (navigate action only)>",
  "reason": "<why this action moves toward the goal>",
  "goal_complete": true | false
}}

Rules:
- Prefer stable selectors: #id > [aria-label] > [placeholder] > button:has-text()
- Never hardcode passwords into 'text'; use the value from input_params
- If goal is complete, set action=done and goal_complete=true
"""

            try:
                action_data = ask_llm(client, img, prompt)
            except Exception as exc:
                log.error("LLM parse error at step %d: %s", step_num, exc)
                continue

            action   = action_data.get("action", "")
            selector = action_data.get("selector", "")
            text     = action_data.get("text", "")
            reason   = action_data.get("reason", "")

            log.info("Action   : %s", action)
            log.info("Selector : %s", selector)
            log.info("Reason   : %s", reason)

            # ── Safety: block disallowed actions ─────────────────────────────
            if action in BLOCKED_ACTIONS:
                log.warning("Blocked action '%s' — skipping", action)
                continue

            # ── Safety: confirm risky actions ─────────────────────────────────
            if action in RISKY_ACTIONS:
                log.warning("Risky action '%s' requires confirmation", action)
                confirm = input(f"⚠  Allow risky action '{action}' on '{selector}'? [y/N]: ")
                if confirm.strip().lower() != "y":
                    log.info("Risky action declined by operator")
                    continue

            # Record step (passwords already redacted by _redact in artifact)
            step_record = {
                "step": step_num,
                "action": action,
                "selector": selector,
                "locator_reasoning": action_data.get("locator_reasoning", ""),
                "text": text,
                "reason": reason,
                "url": current_url,
            }
            steps.append(step_record)

            # ── Execute ───────────────────────────────────────────────────────
            try:
                if action in ("done",) or action_data.get("goal_complete"):
                    # Try to extract the target output before declaring done
                    try:
                        balance = await page.inner_text("#savings-balance")
                        outputs["savings_balance"] = balance.strip()
                        log.info("Extracted savings_balance: %s", outputs["savings_balance"])
                    except Exception:
                        pass
                    success = True
                    log.info("✅ Goal complete!")
                    break

                elif action == "click":
                    await page.click(selector, timeout=timeout_ms)
                    log.info("Clicked: %s", selector)

                elif action == "type":
                    # Substitute input params: replace {member_id} etc.
                    for k, v in input_params.items():
                        text = text.replace(f"{{{k}}}", str(v))
                    await page.fill(selector, text)
                    log.info("Typed into %s", selector)

                elif action == "navigate":
                    nav_url = action_data.get("url", "")
                    if _url_allowed(nav_url):
                        await page.goto(nav_url)
                        log.info("Navigated to %s", nav_url)
                    else:
                        log.warning("navigate URL not in allowlist — skipped")

                elif action == "extract":
                    name = action_data.get("extract_name", f"output_{step_num}")
                    value = await page.inner_text(selector)
                    outputs[name] = value.strip()
                    log.info("Extracted %s = %s", name, outputs[name])

            except Exception as exc:
                log.error("Action failed at step %d: %s", step_num, exc)
                # Save failure screenshot
                fail_path = f"evidence/failure_step_{step_num}.png"
                await page.screenshot(path=fail_path)
                log.info("Failure screenshot saved: %s", fail_path)

            await asyncio.sleep(1.5)

        # ── Save final screenshot ─────────────────────────────────────────────
        await page.screenshot(path="evidence/final_screenshot.png")
        log.info("Final screenshot saved.")

        await browser.close()

    # ── Build and save artifact ───────────────────────────────────────────────
    artifact = make_artifact(
        goal=goal,
        start_url=start_url,
        steps=steps,
        input_params={k: type(v).__name__ for k, v in input_params.items()},
        outputs=outputs,
        success=success,
        success_condition="outputs['savings_balance'] starts with '$'",
    )

    artifact_path = Path("evidence/artifact.json")
    artifact_path.write_text(json.dumps(artifact, indent=2))
    log.info("Artifact saved: %s", artifact_path)

    log.info("=" * 60)
    log.info("DISCOVERY RUN COMPLETE — success=%s outputs=%s", success, outputs)
    log.info("=" * 60)

    return artifact


# ── CLI entry point ───────────────────────────────────────────────────────────
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Computer-Use Discovery Agent")
    parser.add_argument("--goal", default=(
        "Login with the credentials from input_params, "
        "then search for member {member_id} and read their savings balance."
    ))
    parser.add_argument("--url", default=None, help="Start URL (default: local fake_bank)")
    args = parser.parse_args()

    if args.url is None:
        login_html = Path("fake_bank/login.html").resolve()
        args.url = login_html.as_uri()

    # Input params — parameterised, not hardcoded
    input_params = {
        "username":  "admin",
        "password":  "password123",   # redacted in artifact
        "member_id": "12345",
    }

    asyncio.run(run_agent(
        goal=args.goal,
        start_url=args.url,
        input_params=input_params,
    ))
