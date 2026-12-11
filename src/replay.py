"""
replay.py — Deterministic replay engine
Re-runs a saved capability artifact without the LLM in the decision loop.

Usage:
    python src/replay.py --artifact evidence/artifact.json \
                         --params '{"member_id": "12345"}'

    python src/replay.py   # uses defaults for quick testing
"""

import argparse
import asyncio
import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from playwright.async_api import async_playwright, Page, TimeoutError as PWTimeout

# ── Logging ───────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler("evidence/replay.log", mode="w"),
    ],
)
log = logging.getLogger("replay")

# ── Safety: allowlist ─────────────────────────────────────────────────────────
ALLOWED_URL_PREFIXES = [
    "file:///",
    "http://localhost",
    "http://127.0.0.1",
]


def _url_allowed(url: str) -> bool:
    return any(url.startswith(p) for p in ALLOWED_URL_PREFIXES)


# ── Error taxonomy ────────────────────────────────────────────────────────────
class BusinessOutcome(Exception):
    """Expected business result — not a crash (e.g. 'member not found')."""

class RecoverableError(Exception):
    """Transient failure — worth a retry (e.g. slow load, known interstitial)."""

class HardFailure(Exception):
    """Unrecoverable — stop and surface clear diagnostic."""


# ── Locator strategy ─────────────────────────────────────────────────────────
async def find_element(page: Page, selector: str, timeout_ms: int = 5000):
    """
    Try the recorded selector, then common fallbacks.
    Returns a Playwright Locator or raises HardFailure.
    """
    strategies = [
        selector,                                       # exact recorded selector
        selector.replace('"', "'"),                     # quote normalisation
    ]
    for s in strategies:
        try:
            loc = page.locator(s).first
            await loc.wait_for(state="visible", timeout=timeout_ms)
            return loc
        except Exception:
            continue

    raise HardFailure(
        f"Element not found after trying {len(strategies)} selectors. "
        f"Original selector: {selector!r}"
    )


# ── Human escalation ─────────────────────────────────────────────────────────
def escalate_to_human(context_info: dict) -> None:
    """
    Pause automation and hand control to a human operator.
    Prints a structured intervention request with full context.
    In a production system this would POST to an operator console.
    """
    log.warning("=" * 60)
    log.warning("🚨 HUMAN INTERVENTION REQUIRED")
    log.warning("Capability : %s", context_info.get("goal"))
    log.warning("Step       : %d — %s", context_info.get("step"), context_info.get("action"))
    log.warning("Selector   : %s", context_info.get("selector"))
    log.warning("Reason     : %s", context_info.get("reason"))
    log.warning("URL        : %s", context_info.get("url"))
    log.warning("=" * 60)
    log.warning("Please operate the live browser session manually.")
    log.warning("When done, press ENTER to hand control back to automation.")
    input("\n⏸  [HUMAN IN CONTROL] Press ENTER to resume automation ...\n")
    log.info("Control returned to automation.")


# ── Checkpoint verification ───────────────────────────────────────────────────
async def verify_checkpoint(page: Page, checkpoint: dict) -> tuple[bool, str]:
    """
    Assert the success condition declared in the artifact.
    Returns (passed: bool, observed: str).
    """
    selector = checkpoint.get("selector", "")
    expected = checkpoint.get("expected_contains", "")
    if not selector:
        return True, "(no checkpoint defined)"
    try:
        observed = await page.inner_text(selector, timeout=4000)
        passed = expected in observed
        return passed, observed.strip()
    except Exception as exc:
        return False, f"ERROR: {exc}"


# ── Main replay loop ──────────────────────────────────────────────────────────
async def replay(
    artifact_path: str,
    input_params: dict,
    timeout_ms: int = 5000,
    max_retries: int = 2,
) -> dict:

    log.info("=" * 60)
    log.info("REPLAY STARTED")
    log.info("Artifact: %s", artifact_path)
    log.info("Params  : %s", input_params)
    log.info("=" * 60)

    Path("evidence").mkdir(exist_ok=True)

    # ── Load artifact ─────────────────────────────────────────────────────────
    try:
        artifact = json.loads(Path(artifact_path).read_text())
    except Exception as exc:
        log.error("Could not load artifact: %s", exc)
        sys.exit(1)

    goal        = artifact.get("goal", "")
    start_url   = artifact.get("start_url", "")
    steps       = artifact.get("steps", [])
    checkpoint  = artifact.get("checkpoint", {})
    expected_outputs = artifact.get("outputs", {})

    log.info("Goal       : %s", goal)
    log.info("Steps      : %d", len(steps))
    log.info("Checkpoint : %s", checkpoint)

    if not _url_allowed(start_url):
        log.error("start_url not in allowlist: %s", start_url)
        sys.exit(1)

    # ── Result envelope ───────────────────────────────────────────────────────
    result = {
        "success":         False,
        "outcome":         "unknown",   # "success" | "business_outcome" | "hard_failure" | "escalated"
        "steps_completed": 0,
        "total_steps":     len(steps),
        "outputs":         {},
        "errors":          [],
        "human_actions":   [],
        "checkpoint":      {},
        "timestamp":       datetime.now(timezone.utc).isoformat(),
    }

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=False)
        context = await browser.new_context()
        page    = await context.new_page()

        # Navigate to entry point
        if start_url:
            await page.goto(start_url)
            await asyncio.sleep(1.5)
        else:
            log.warning("No start_url in artifact — starting from current page")

        for step in steps:
            step_num = step.get("step")
            action   = step.get("action", "")
            selector = step.get("selector", "")
            text     = step.get("text", "")

            # Substitute runtime params: {member_id} → actual value
            for k, v in input_params.items():
                text = text.replace(f"{{{k}}}", str(v))
                selector = selector.replace(f"{{{k}}}", str(v))

            log.info("--- Step %d: %s ---", step_num, action)

            if action == "done":
                log.info("Done step — stopping replay loop")
                break

            # ── Safety: re-check URL ─────────────────────────────────────────
            if not _url_allowed(page.url):
                result["errors"].append(f"Step {step_num}: navigation left allowlist ({page.url})")
                result["outcome"] = "hard_failure"
                break

            attempt = 0
            while attempt <= max_retries:
                try:
                    if action == "click":
                        elem = await find_element(page, selector, timeout_ms)
                        await elem.click()
                        log.info("Clicked: %s", selector)

                    elif action == "type":
                        elem = await find_element(page, selector, timeout_ms)
                        await elem.fill(text)
                        log.info("Typed into %s", selector)

                    elif action == "navigate":
                        nav_url = step.get("url", "")
                        if _url_allowed(nav_url):
                            await page.goto(nav_url)
                            log.info("Navigated to %s", nav_url)
                        else:
                            raise HardFailure(f"navigate URL not in allowlist: {nav_url}")

                    elif action == "extract":
                        name = step.get("extract_name", f"output_{step_num}")
                        value = await page.inner_text(selector, timeout=timeout_ms)
                        result["outputs"][name] = value.strip()
                        log.info("Extracted %s = %s", name, result["outputs"][name])

                    result["steps_completed"] += 1
                    await asyncio.sleep(1.0)
                    break   # success — exit retry loop

                # ── Recoverable: retry ───────────────────────────────────────
                except (PWTimeout, RecoverableError) as exc:
                    attempt += 1
                    log.warning("Step %d recoverable error (attempt %d/%d): %s",
                                step_num, attempt, max_retries + 1, exc)
                    if attempt > max_retries:
                        # Escalate to human
                        ctx = {
                            "goal": goal, "step": step_num, "action": action,
                            "selector": selector, "reason": str(exc),
                            "url": page.url,
                        }
                        await page.screenshot(path=f"evidence/escalation_step_{step_num}.png")
                        escalate_to_human(ctx)
                        result["human_actions"].append({
                            "step": step_num, "reason": str(exc), "time": datetime.now(timezone.utc).isoformat()
                        })
                        result["outcome"] = "escalated"
                        result["steps_completed"] += 1
                    else:
                        await asyncio.sleep(2.0)

                # ── Business outcome ─────────────────────────────────────────
                except BusinessOutcome as exc:
                    log.info("Business outcome at step %d: %s", step_num, exc)
                    result["outcome"] = "business_outcome"
                    result["errors"].append(f"Step {step_num} business outcome: {exc}")
                    break

                # ── Hard failure ─────────────────────────────────────────────
                except HardFailure as exc:
                    log.error("Hard failure at step %d: %s", step_num, exc)
                    fail_path = f"evidence/failure_step_{step_num}.png"
                    await page.screenshot(path=fail_path)
                    result["errors"].append({
                        "step":     step_num,
                        "action":   action,
                        "selector": selector,
                        "error":    str(exc),
                        "screenshot": fail_path,
                    })
                    result["outcome"] = "hard_failure"
                    break

        # ── Checkpoint verification ───────────────────────────────────────────
        log.info("Verifying checkpoint: %s", checkpoint)
        cp_passed, cp_observed = await verify_checkpoint(page, checkpoint)
        result["checkpoint"] = {
            "selector":  checkpoint.get("selector"),
            "expected":  checkpoint.get("expected_contains"),
            "observed":  cp_observed,
            "passed":    cp_passed,
        }
        log.info("Checkpoint: passed=%s observed=%r", cp_passed, cp_observed)

        # ── Extract primary output if not already extracted ───────────────────
        if "savings_balance" not in result["outputs"]:
            try:
                balance = await page.inner_text("#savings-balance", timeout=3000)
                result["outputs"]["savings_balance"] = balance.strip()
                log.info("Extracted savings_balance: %s", result["outputs"]["savings_balance"])
            except Exception:
                log.warning("Could not extract #savings-balance from final page")

        # ── Determine overall success ─────────────────────────────────────────
        if cp_passed and result["outcome"] not in ("hard_failure", "business_outcome"):
            result["success"] = True
            result["outcome"] = "success"

        # ── Save evidence ─────────────────────────────────────────────────────
        await page.screenshot(path="evidence/replay_screenshot.png")
        log.info("Replay screenshot saved.")

        await browser.close()

    # ── Save structured result ────────────────────────────────────────────────
    result_path = Path("evidence/replay_result.json")
    result_path.write_text(json.dumps(result, indent=2))
    log.info("Replay result saved: %s", result_path)

    log.info("=" * 60)
    log.info("REPLAY COMPLETE")
    log.info("Outcome         : %s", result["outcome"])
    log.info("Steps completed : %d / %d", result["steps_completed"], result["total_steps"])
    log.info("Outputs         : %s", result["outputs"])
    log.info("Errors          : %d", len(result["errors"]))
    log.info("=" * 60)

    return result


# ── CLI entry point ───────────────────────────────────────────────────────────
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Deterministic Replay Engine")
    parser.add_argument("--artifact", default="evidence/artifact.json")
    parser.add_argument("--params",   default='{"member_id": "12345"}',
                        help="JSON object of runtime input parameters")
    args = parser.parse_args()

    params = json.loads(args.params)
    result = asyncio.run(replay(artifact_path=args.artifact, input_params=params))

    # Exit with non-zero if replay failed
    sys.exit(0 if result["success"] else 1)
