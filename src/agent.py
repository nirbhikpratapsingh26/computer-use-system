import asyncio
import json
import os
import io
from datetime import datetime
from dotenv import load_dotenv
from playwright.async_api import async_playwright
from google import genai
import PIL.Image

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

async def run_agent(goal, start_url):
    steps = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        page = await browser.new_page()
        await page.goto(start_url)
        await asyncio.sleep(2)
        print("Browser opened!")
        for step_num in range(1, 15):
            shot = await page.screenshot()
            img = PIL.Image.open(io.BytesIO(shot))
            prompt = f"Goal: {goal}. URL: {page.url}. Step {step_num}. Reply ONLY valid JSON with these keys: action (click or type or done), selector (css selector), text (text to type), goal_complete (true or false). No extra text."
            r = client.models.generate_content(model="gemini-3.5-flash-lite", contents=[prompt, img])
            reply = r.text.strip()
            if "```" in reply:
                reply = reply.split("```")[1]
                if reply.startswith("json"):
                    reply = reply[4:]
            reply = reply.strip()
            print(f"AI: {reply}")
            try:
                d = json.loads(reply)
            except Exception as e:
                print(f"Parse error: {e}")
                continue
            steps.append({
                "step": step_num,
                "action": d.get("action"),
                "selector": d.get("selector", ""),
                "text": d.get("text", ""),
                "url": page.url
            })
            if d.get("goal_complete") or d.get("action") == "done":
                print("Goal complete!")
                break
            if d.get("action") == "click":
                try:
                    await page.click(d["selector"], timeout=5000)
                    print(f"Clicked: {d['selector']}")
                except Exception as e:
                    print(f"Click failed: {e}")
            if d.get("action") == "type":
                try:
                    await page.fill(d["selector"], d.get("text", ""))
                    print(f"Typed into: {d['selector']}")
                except Exception as e:
                    print(f"Type failed: {e}")
            await asyncio.sleep(2)
        await page.screenshot(path="evidence/final_screenshot.png")
        with open("evidence/artifact.json", "w") as f:
            json.dump({"goal": goal, "steps": steps, "created_at": datetime.now().isoformat()}, f, indent=2)
        print("Artifact saved!")
        await browser.close()

import pathlib
start_url = pathlib.Path("fake_bank/login.html").resolve().as_uri()
goal = "Login with username admin and password password123, then search for member 12345 and find their savings balance"
asyncio.run(run_agent(goal, start_url))
