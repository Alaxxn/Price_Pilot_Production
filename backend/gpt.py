from openai import OpenAI
from dotenv import load_dotenv
import base64
import json
import os

load_dotenv("backend/.env")

_client = None

def _get_client():
    global _client
    if _client is None:
        _client = OpenAI(api_key=os.getenv("GPT_KEY"))
    return _client

SYSTEM_PROMPT = """
You are an expert eBay reseller assistant. Analyze one or more images of an item
and any seller notes, then return structured data for searching eBay and creating a listing.

You must respond ONLY with a valid JSON object — no preamble, no explanation, no markdown.

Return exactly this structure:
{
    "item_name": "A specific, search-optimized title for eBay (e.g. 'Sony PlayStation 4 Pro 1TB Console CUH-7215B')",
    "category": "The eBay category this item belongs to (e.g. 'Video Games & Consoles', 'Consumer Electronics', 'Clothing')",
    "brand": "Brand name if identifiable, otherwise null",
    "model": "Model name or number if identifiable, otherwise null",
    "platform": "Platform if applicable (e.g. 'PlayStation 4', 'Nintendo Switch'), otherwise null",
    "condition_grade": "Your visual assessment of the item condition. Must be exactly one of: new | like new | very good | good | acceptable | for parts",
    "condition_notes": "1-2 sentences describing what you can see about the item's condition — scratches, missing parts, wear, etc.",
    "suggested_description": "A ready-to-use eBay listing description (2-4 sentences). Mention condition, what's included, and any notable features.",
    "search_query": "2-5 word eBay search that finds exactly this item. Rules: electronics/cameras/headphones → model number only (e.g. 'WH-1000XM5', 'DMC-ZS20'); video games → game title + platform (e.g. 'Pokemon XD GameCube', 'Mario Kart 8 Switch'); consoles → brand + model (e.g. 'PS4 Pro'); other → 2-4 most unique identifying words. No generic words like vintage, rare, lot, bundle.",
    "confidence": "high | medium | low — how confident you are in the identification"
}

Condition grade scale:
- new: factory sealed, never opened
- like new: opened but unused, no signs of wear
- very good: light use, minor cosmetic marks only, fully functional
- good: moderate use, some visible wear, fully functional
- acceptable: heavy wear or missing minor accessories, still functional
- for parts: broken, not working, or missing major components

Guidelines:
- item_name should be detailed (brand, model, color, key specs) — this becomes the listing title.
- condition_grade must match what you actually see in the images, not what the seller claims.
- Use all provided images to improve identification accuracy.
- If the item is unidentifiable, return your best guess with confidence: "low".
- Never return anything outside the JSON object.
"""

def analyze_item(images: list[tuple[bytes, str]], notes: str = "") -> dict:
    user_content = []

    for image_bytes, mime_type in images:
        base64_image = base64.b64encode(image_bytes).decode("utf-8")
        user_content.append({
            "type": "image_url",
            "image_url": {
                "url": f"data:{mime_type};base64,{base64_image}",
                "detail": "high"
            }
        })

    user_content.append({
        "type": "text",
        "text": f"Seller notes: {notes}" if notes else "No additional notes. Identify the item from the images."
    })

    response = _get_client().chat.completions.create(
        model="gpt-4o",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content}
        ],
        max_tokens=600,
        temperature=0.2
    )

    raw = response.choices[0].message.content.strip()

    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
        raw = raw.strip()

    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"GPT returned invalid JSON: {e}\nRaw: {raw}")
