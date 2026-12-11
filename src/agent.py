import asyncio
import base64
import json
import os
from datetime import datetime
from dotenv import load_dotenv
from playwright.async_api import async_playwright
import anthropic

load_dotenv()

client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

ALLOWLIST = ["file:///"]

async def take_screenshot(page):
    screenshot = await page.screenshot()
    return base64.standard_b64encode(screenshot).decode("utf-8")

async def run_agent(goal: str, start_url: str):
    print(f"\n🤖 Starting agent...")
    print(f"📋 Goal: {goal}")

    steps = []
    messages = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        page = await browser.new_page()

        if not any(start_url.startswith(allowed) for allowed in ALLOWLIST):
            print("❌ URL not in allowlist! Stopping.")
            return

        await page.goto(start_url)
        await asyncio.sleep(2)

        print("✅ Browser opened. Agent starting...\n")

        for step_num in range(1, 15):
            print(f"--- Step {step_num} ---")

            screenshot_b64 = await take_screenshot(page)
            current_url = page.url

            messages.append({
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": "image/png",
                            "data": screenshot_b64
                        }
                    },
                    {
                        "type": "text",
                        "text": f"""You are automating a browser to complete this goal: {goal}

Current URL: {current_url}
Step number: {step_num}

Look at the screenshot and decide what single action to take next.
Reply in this exact JSON format:
{{
  "action": "click" or "type" or "navigate" or "done",
  "selector": "CSS selector of element to interact with (for click/type)",
  "text": "text to type (for type action only)",
  "url": "url to navigate to (for navigate only)",
  "reason": "why you are doing this",
  "goal_complete": true or false
}}

If the goal is complete, set action to "done" and goal_complete to true.
Only reply with the JSON, nothing else."""
                    }
                ]
            })

            response = client.messages.create(
                model="claude-haiku-4-5-20251101",
                max_tokens=500,
                messages=messages
            )

            reply = response.content[0].text.strip()
            print(f"🧠 AI says: {reply}")

            try:
                action_data = json.loads(reply)
            except:
                print("❌ Could not parse AI response. Skipping.")
                continue

            steps.append({
                "step": step_num,
                "action": action_data.get("action"),
                "selector": action_data.get("selector", ""),
                "text": action_data.get("text", ""),
                "reason": action_data.get("reason", ""),
                "url": current_url
            })

            messages.append({
                "role": "assistant",
                "content": reply
            })

            action = action_data.get("action")

            if action == "done" or action_data.get("goal_complete"):
                print("\n✅ Goal completed!")
                break

            elif action == "click":
                selector = action_data.get("selector")
                try:
                    await page.click(selector, timeout=5000)
                    print(f"✅ Clicked: {selector}")
                except:
                    print(f"❌ Could not click: {selector}")

            elif action == "type":
                selector = action_data.get("selector")
                text = action_data.get("text", "")
                try:
                    await page.fill(selector, text)
                    print(f"✅ Typed '{text}' into {selector}")
                except:
                    print(f"❌ Could not type into: {selector}")

            elif action == "navigate":
                url = action_data.get("url")
                await page.goto(url)
                print(f"✅ Navigated to: {url}")

            await asyncio.sleep(2)

        final_screenshot = await page.screenshot(path="evidence/final_screenshot.png")
        print("\n📸 Screenshot saved to evidence/")

        artifact = {
            "version": "1.0",
            "goal": goal,
            "created_at": datetime.now().isoformat(),
            "start_url": start_url,
            "steps": steps,
            "success_condition": "goal_complete == true"
        }

        with open("evidence/artifact.json", "w") as f:
            json.dump(artifact, f, indent=2)

        print("💾 Artifact saved to evidence/artifact.json")
        print("\n🎉 Agent run complete!")

        await browser.close()
        return artifact

if __name__ == "__main__":
    import pathlib
    login_path = pathlib.Path("fake_bank/login.html").resolve()
    start_url = login_path.as_uri()

    goal = "Login with username admin and password password123, then search for member 12345 and find their savings balance"

    asyncio.run(run_agent(goal, start_url))