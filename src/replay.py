import asyncio
import json
import os
from datetime import datetime
from playwright.async_api import async_playwright

async def replay(artifact_path: str, params: dict = {}):
    print(f"\n▶️  Starting replay...")
    print(f"📂 Loading artifact: {artifact_path}")

    with open(artifact_path, "r") as f:
        artifact = json.load(f)

    goal = artifact["goal"]
    start_url = artifact["start_url"]
    steps = artifact["steps"]

    print(f"📋 Goal: {goal}")
    print(f"🔢 Total steps to replay: {len(steps)}\n")

    results = {
        "success": False,
        "steps_completed": 0,
        "errors": [],
        "outputs": {},
        "timestamp": datetime.now().isoformat()
    }

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        page = await browser.new_page()

        await page.goto(start_url)
        await asyncio.sleep(2)

        for step in steps:
            step_num = step["step"]
            action = step["action"]
            selector = step.get("selector", "")
            text = step.get("text", "")

            # Replace params if any
            for key, value in params.items():
                text = text.replace(f"{{{key}}}", value)

            print(f"--- Replaying Step {step_num}: {action} ---")

            try:
                if action == "click":
                    await page.click(selector, timeout=5000)
                    print(f"✅ Clicked: {selector}")

                elif action == "type":
                    await page.fill(selector, text)
                    print(f"✅ Typed: '{text}'")

                elif action == "navigate":
                    url = step.get("url", "")
                    await page.goto(url)
                    print(f"✅ Navigated to: {url}")

                elif action == "done":
                    print("✅ Done step reached!")
                    break

                results["steps_completed"] += 1
                await asyncio.sleep(2)

            except Exception as e:
                error_msg = f"Step {step_num} failed: {str(e)}"
                print(f"❌ {error_msg}")
                results["errors"].append(error_msg)

                # Human escalation
                print("\n🚨 STUCK! Human help needed!")
                print("👉 Please manually complete this step in the browser")
                input("⏸️  Press ENTER when you are done to resume...\n")

        # Check success
        try:
            balance = await page.inner_text("#savings-balance")
            results["outputs"]["savings_balance"] = balance
            results["success"] = True
            print(f"\n💰 Savings Balance found: {balance}")
        except:
            results["success"] = len(results["errors"]) == 0

        # Save result
        with open("evidence/replay_result.json", "w") as f:
            json.dump(results, f, indent=2)

        # Save screenshot
        await page.screenshot(path="evidence/replay_screenshot.png")

        print(f"\n📊 Replay Result:")
        print(f"   Success: {results['success']}")
        print(f"   Steps completed: {results['steps_completed']}/{len(steps)}")
        print(f"   Errors: {len(results['errors'])}")
        print(f"💾 Results saved to evidence/replay_result.json")

        await browser.close()
        return results

if __name__ == "__main__":
    asyncio.run(replay("evidence/artifact.json"))