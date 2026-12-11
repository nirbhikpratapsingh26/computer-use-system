import asyncio
import json
import os
import pathlib
from datetime import datetime
from playwright.async_api import async_playwright

async def replay(artifact_path):
    print("\n▶️  Starting replay...")
    print(f"📂 Loading artifact: {artifact_path}")

    with open(artifact_path, "r") as f:
        artifact = json.load(f)

    goal = artifact.get("goal", "")
    start_url = artifact.get("start_url") or pathlib.Path("fake_bank/login.html").resolve().as_uri()
    steps = artifact.get("steps", [])

    print(f"📋 Goal: {goal}")
    print(f"🔢 Total steps to replay: {len(steps)}\n")

    results = {
        "success": False,
        "steps_completed": 0,
        "errors": [],
        "timestamp": datetime.now().isoformat()
    }

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        page = await browser.new_page()

        await page.goto(start_url)
        await asyncio.sleep(2)

        for step in steps:
            step_num = step.get("step")
            action = step.get("action")
            selector = step.get("selector", "")
            text = step.get("text", "")

            print(f"--- Replaying Step {step_num}: {action} ---")

            if action == "done":
                print("✅ Done step reached!")
                break

            if action == "click":
                try:
                    await page.click(selector, timeout=5000)
                    print(f"✅ Clicked: {selector}")
                    results["steps_completed"] += 1
                except Exception as e:
                    print(f"❌ Click failed: {e}")
                    print("\n🚨 Human help needed!")
                    input("👉 Fix manually then press ENTER to continue...")

            if action == "type":
                try:
                    await page.fill(selector, text)
                    print(f"✅ Typed: {text}")
                    results["steps_completed"] += 1
                except Exception as e:
                    print(f"❌ Type failed: {e}")
                    results["errors"].append(str(e))

            await asyncio.sleep(1)

        results["success"] = len(results["errors"]) == 0

        await page.screenshot(path="evidence/replay_screenshot.png")

        with open("evidence/replay_result.json", "w") as f:
            json.dump(results, f, indent=2)

        print(f"\n📊 Replay Result:")
        print(f"   Success: {results['success']}")
        print(f"   Steps completed: {results['steps_completed']}/{len(steps)}")
        print(f"   Errors: {len(results['errors'])}")
        print("💾 Results saved!")

        await browser.close()
        return results

asyncio.run(replay("evidence/artifact.json"))
