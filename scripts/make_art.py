"""Make Lamma's prize pictures (dishes, drinks, postcards) with Gemini's image model.

Usage: python scripts/make_art.py [--only id,id] [--ref-dir DIR] [--cap 5.00] [--redo]

Each picture is saved twice: the model's full-size PNG in .superpowers/art-raw/ (git-ignored) and a
small webp in public/art/<id>.webp for the app. Pictures that already exist are skipped unless --redo.
Spending stops before it would pass --cap dollars; the run's cost goes to .superpowers/art-raw/cost.json.
Keys: GEMINI_API_KEY, read by make_audio.load_keys (environment, .env or ~/.config/lamma-voices.env).
The key is never printed.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MODEL = "gemini-3.1-flash-image"
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
#: Dollars per picture by size (Gemini API pricing, standard tier, December 2026).
PRICE = {"512": 0.045, "1K": 0.067}

STYLE = (
    "Flat illustration with a soft, warm, hand-made feel, like a modern cookbook or travel poster. "
    "Muted warm palette: cream background (#faf7f2), deep teal (#0f5e59), terracotta (#d9693f), sand and warm browns, "
    "with natural food colours. Clean simple shapes, gentle shading, thin or no outlines. "
    "No text, no letters, no numbers, no logos, no watermark, no faces."
)
FRAMING = {
    "dish": "Seen from directly above, centred, the dish filling about 80% of a square frame, on a plain cream background with a soft shadow.",
    "drink": "Seen from the front at a slight angle, centred; the glass or cup fills about 75% of the frame height and stands directly on the plain cream background with a soft shadow. No border, card, frame or inset panel.",
    "postcard": "A landscape scene that fills the whole frame edge to edge, like a vintage travel postcard illustration. Every sign, awning, boat and shop front is blank: no writing or lettering anywhere.",
}
SIZE = {"dish": (384, 384), "drink": (384, 384), "postcard": (600, 400)}
ASPECT = {"dish": "1:1", "drink": "1:1", "postcard": "3:2"}


@dataclass(frozen=True)
class Art:
    id: str
    kind: str
    subject: str


ART = [
    Art("dish-ful", "dish", "Ful medames: a round clay bowl of stewed fava beans topped with olive oil, cumin and chopped parsley, a lemon wedge beside it"),
    Art("dish-taameya", "dish", "Ta'meya, Egyptian falafel made with fava beans: five round sesame-crusted pieces, one broken open to show a green inside, with a little bowl of tahini"),
    Art("dish-koshari", "dish", "Koshari: a bowl of rice, brown lentils, small macaroni and chickpeas, topped with red tomato sauce and crispy fried onions"),
    Art("dish-molokhia", "dish", "Molokhia: a bowl of smooth bright green jute-leaf soup, beside a small bowl of white rice"),
    Art("dish-mahshi", "dish", "Mahshi: a plate of tightly rolled stuffed vine leaves with stuffed small courgettes and peppers"),
    Art("dish-feteer", "dish", "Feteer meshaltet: a round, golden, flaky layered pastry cut into wedges, with a small bowl of honey"),
    Art("dish-fatta", "dish", "Fatta: a round dish of rice over crisp bread, covered in a garlic tomato sauce, with pieces of lamb on top"),
    Art("dish-hawawshi", "dish", "Hawawshi: two round crisp-baked flatbreads stuffed with spiced minced meat, cut in half to show the filling"),
    Art("dish-om-ali", "dish", "Om ali: an oval clay dish of baked pastry in milk with nuts and raisins, golden on top"),
    Art("dish-konafa", "dish", "Konafa: a round tray of golden shredded-pastry dessert, one slice cut to show a cream filling, topped with chopped pistachios"),
    Art("drink-shai", "drink", "Shai bel na'na': a small clear Egyptian tea glass of dark amber tea with fresh mint leaves in it, on a small saucer"),
    Art("drink-ahwa", "drink", "Egyptian coffee in a small white demitasse cup with a light foam on top, beside a small brass coffee pot (kanaka)"),
    Art("drink-karkadeh", "drink", "Karkadeh: a tall glass of deep red hibiscus drink with ice, a few dried hibiscus flowers beside it"),
    Art("drink-asab", "drink", "'Asab: a tall glass of pale green-gold sugarcane juice with foam on top, a short piece of sugarcane beside it"),
    Art("drink-sahlab", "drink", "Sahlab: a cup of warm, creamy white milk drink topped with cinnamon, coconut and chopped nuts"),
    Art("drink-lamoon", "drink", "Lamoon bel na'na': a glass of frothy pale green lemon and mint juice with a lemon slice on the rim"),
    Art("drink-mango", "drink", "A tall glass of thick orange mango juice, with a ripe mango beside it"),
    Art("postcard-cairo", "postcard", "A Cairo street corner: old apartment buildings with wooden balconies and shutters, a small kiosk, a minaret in the distance, warm afternoon light"),
    Art("postcard-alexandria", "postcard", "The Corniche in Alexandria: a curved seafront road along the blue Mediterranean, old cream buildings, small blue fishing boats"),
    Art("postcard-felucca", "postcard", "A felucca with a white triangular sail on the Nile at sunset, palm trees on the far bank"),
    Art("postcard-khan", "postcard", "Khan el-Khalili market in Cairo: a narrow lane with hanging brass lanterns, stone arches and stalls"),
    Art("postcard-giza", "postcard", "The Giza pyramids at golden hour above warm desert sand"),
    Art("postcard-aswan", "postcard", "Aswan: the Nile with smooth granite rocks, colourful Nubian houses on the bank and a felucca"),
    Art("postcard-luxor", "postcard", "Luxor: tall columns of Karnak temple with carved hieroglyph-like patterns in warm light"),
    Art("postcard-siwa", "postcard", "Siwa oasis: palm groves, a clear spring pool and the mud-brick ruins of Shali"),
    Art("postcard-portsaid", "postcard", "Port Said: old buildings with wooden verandas by the Suez Canal, a ship passing"),
    Art("postcard-dahab", "postcard", "Dahab: the Red Sea shore with turquoise water, the mountains of Sinai behind, low cushioned seaside cafés"),
]


def prompt_for(a: Art) -> str:
    return f"{a.subject}. {FRAMING[a.kind]} {STYLE}"


class Budget:
    """Counts pictures against a dollar cap; take() says whether one more fits."""

    def __init__(self, cap: float, each: float):
        self.cap, self.each, self.spent, self.made = cap, each, 0.0, 0

    def take(self) -> bool:
        if self.spent + self.each > self.cap + 1e-9:
            return False
        self.spent += self.each
        self.made += 1
        return True


def fit(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Centre-crop to the shape of size, then scale to it."""
    w, h = img.size
    want = size[0] / size[1]
    if w / h > want:
        nw = round(h * want)
        img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w / want)
        img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return img.convert("RGB").resize(size, Image.LANCZOS)


def generate(key: str, a: Art, size: str, ref: Path | None) -> bytes:
    parts: list[dict] = [{"text": prompt_for(a) + (" Match the style of the reference picture exactly." if ref else "")}]
    if ref:
        parts.append({"inlineData": {"mimeType": "image/png", "data": base64.b64encode(ref.read_bytes()).decode()}})
    body = {
        "contents": [{"parts": parts}],
        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": ASPECT[a.kind], "imageSize": size}},
    }
    req = urllib.request.Request(
        URL.format(model=MODEL),
        data=json.dumps(body).encode(),
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=180) as r:
        data = json.load(r)
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            if "inlineData" in part:
                return base64.b64decode(part["inlineData"]["data"])
    reason = (data.get("candidates") or [{}])[0].get("finishReason") or data.get("promptFeedback", {})
    raise RuntimeError(f"no picture ({reason})")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--ref-dir", default="", help="a folder with <kind>.png style references")
    ap.add_argument("--cap", type=float, default=5.0)
    ap.add_argument("--size", default="512", choices=sorted(PRICE))
    ap.add_argument("--redo", action="store_true")
    args = ap.parse_args(argv)

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from make_audio import load_keys

    key = load_keys(["GEMINI_API_KEY"])["GEMINI_API_KEY"]
    raw, out = ROOT / ".superpowers" / "art-raw", ROOT / "public" / "art"
    raw.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    only = {s for s in args.only.split(",") if s}
    budget = Budget(args.cap, PRICE[args.size])
    failed: list[str] = []
    for a in ART:
        if only and a.id not in only:
            continue
        if (out / f"{a.id}.webp").exists() and not args.redo:
            continue
        ref = Path(args.ref_dir) / f"{a.kind}.png" if args.ref_dir else None
        ref = ref if ref and ref.exists() and ref.stem != a.id else None
        if not budget.take():
            print(f"stopped: the next picture would pass the ${args.cap:.2f} cap")
            break
        for attempt in range(3):
            try:
                png = generate(key, a, args.size, ref)
                break
            except (urllib.error.HTTPError, urllib.error.URLError, RuntimeError, TimeoutError) as e:
                detail = e.read().decode(errors="replace")[:300] if isinstance(e, urllib.error.HTTPError) else str(e)
                print(f"{a.id}: try {attempt + 1} failed: {detail}")
                time.sleep(5 * (attempt + 1))
        else:
            failed.append(a.id)
            continue
        (raw / f"{a.id}.png").write_bytes(png)
        fit(Image.open(io.BytesIO(png)), SIZE[a.kind]).save(out / f"{a.id}.webp", "WEBP", quality=78, method=6)
        print(f"{a.id}: ok ({(out / f'{a.id}.webp').stat().st_size // 1024} KB)")
    cost_file = raw / "cost.json"
    log = json.loads(cost_file.read_text()) if cost_file.exists() else []
    log.append({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "model": MODEL, "size": args.size,
                "pictures": budget.made, "dollars": round(budget.spent, 3), "failed": failed})
    cost_file.write_text(json.dumps(log, indent=1))
    print(f"made {budget.made} pictures, about ${budget.spent:.2f}; failed: {failed or 'none'}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
