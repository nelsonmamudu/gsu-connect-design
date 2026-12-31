#!/usr/bin/env python3
"""Build the data files, images and downloads for gsu-connect-design.

Sources:
  --gsu   local checkout of nelsonmamudu/GSU-Connect (main)
  --side  local checkout of nelsonmamudu/gsu-connect-side-by-side (main)
  --out   this repository root

Examples:
  python3 tools/build.py --gsu ../GSU-Connect --side ../gsu-connect-side-by-side --out .
  python3 tools/build.py --gsu ../GSU-Connect --side ../gsu-connect-side-by-side --out . --assets
  python3 tools/build.py --gsu ../GSU-Connect --side ../gsu-connect-side-by-side --out . --zips
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import re
import shutil
import subprocess
import zipfile
from pathlib import Path

VARIANT_WIDTHS = ("375", "320")


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


def read_json(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def fresh_captures(gsu: Path):
    """Return row -> selected capture files from comparison/design-vs-app/*/app."""
    base = gsu / "comparison" / "design-vs-app"
    groups = collections.defaultdict(lambda: collections.defaultdict(list))
    for folder in sorted(os.listdir(base)):
        app = base / folder / "app"
        if not app.is_dir():
            continue
        for name in sorted(os.listdir(app)):
            m = re.match(r"^(\d+)-(.+?)(?:-(375|320)(-dark)?|-sheet)\.png$", name)
            if not m:
                continue
            row = int(m.group(1))
            slug = m.group(2)
            if name.endswith("-sheet.png"):
                kind = "sheet"
            else:
                kind = f"{m.group(3)}{'-dark' if m.group(4) else ''}"
            groups[row][slug].append({"folder": folder, "name": name, "kind": kind, "path": app / name})
    out = {}
    for row, slugs in groups.items():
        # Prefer the slug that matches the Door Book id, then the first slug with all four variants.
        chosen_slug = None
        for slug, files in slugs.items():
            kinds = {f["kind"] for f in files}
            if all(k in kinds for k in ("375", "375-dark", "320", "320-dark")):
                chosen_slug = slug
                break
        if chosen_slug is None:
            chosen_slug = sorted(slugs)[0]
        files = slugs[chosen_slug]
        by_kind = {}
        for f in files:
            by_kind.setdefault(f["kind"], f)
        sheet = by_kind.get("sheet")
        if sheet is None:
            # Any sheet with the same row is better than none.
            for slug, other in sorted(slugs.items()):
                for f in other:
                    if f["kind"] == "sheet":
                        sheet = f
                        break
                if sheet:
                    break
        out[row] = {
            "folder": files[0]["folder"],
            "slug": chosen_slug,
            "variants": {k: v for k, v in by_kind.items() if k != "sheet"},
            "sheet": sheet,
        }
    return out


def parse_motion(gsu: Path):
    motion_dir = gsu / "docs" / "motion"
    sm = read_json(motion_dir / "screen-motion.json")

    # Pattern library
    lib = (motion_dir / "02-pattern-library.md").read_text(encoding="utf-8")
    blocks = re.split(r"(?m)^### ", lib)[1:]
    patterns = {}
    for block in blocks:
        first, _, rest = block.partition("\n")
        m = re.match(r"(.+?)\s+`([a-z0-9-]+)`\s*$", first.strip())
        if not m:
            continue
        pid = m.group(2)
        def field(label):
            mm = re.search(rf"\*\*{label}:\*\*\s*(.+)", rest)
            return mm.group(1).strip() if mm else ""
        timeline = []
        tl = re.search(r"\*\*Timeline\*\*\n(.+?)(?:\n\n|\Z)", rest, re.S)
        if tl:
            for line in tl.group(1).splitlines():
                line = line.strip()
                if line.startswith("- "):
                    timeline.append(line[2:].strip())
        used = re.search(r"\*\*Used on:\*\*\s*(.+)", rest)
        patterns[pid] = {
            "id": pid,
            "name": m.group(1).strip(),
            "where": field("Where"),
            "trigger": field("Trigger"),
            "makes": field("What makes it ours"),
            "timeline": timeline,
            "values": field("Key values"),
            "haptic": field("Haptic"),
            "reduced": field("Reduced-motion twin"),
            "not": field("Do NOT"),
            "used": used.group(1).strip() if used else "",
        }

    tokens_md = (motion_dir / "01-principles-and-tokens.md").read_text(encoding="utf-8")
    def table_rows(section):
        mm = re.search(rf"## {section}\n(.+?)(?:\n## |\Z)", tokens_md, re.S)
        rows = []
        if not mm:
            return rows
        for line in mm.group(1).splitlines():
            if line.startswith("|") and not re.match(r"^\|[-| ]+\|$", line):
                cells = [c.strip() for c in line.strip().strip("|").split("|")]
                if cells and not cells[0].startswith("Token") and not cells[0].startswith("Tier") and not cells[0].startswith("Id") and not cells[0].startswith("Type") and not cells[0].startswith("Name"):
                    rows.append(cells)
        return rows

    tiers = []
    for cells in table_rows("Motion tiers (every chapter has one)"):
        if len(cells) >= 3:
            m = re.match(r"\*\*(.+?)\*\* \(`(.+?)`\)", cells[0])
            if m:
                tiers.append({"name": m.group(1), "id": m.group(2), "allowed": cells[1], "longest": cells[2]})

    durations = [{"token": c[0].strip("`"), "value": c[1], "use": c[2] if len(c) > 2 else ""} for c in table_rows("Durations") if len(c) >= 2]
    easings = [{"token": c[0].strip("`"), "curve": c[1].strip("`"), "use": c[2] if len(c) > 2 else ""} for c in table_rows("Easings (tweens)") if len(c) >= 3]
    springs = [{"token": c[0].strip("`"), "stiffness": c[1], "settles": c[2], "overshoot": c[3], "use": c[4] if len(c) > 4 else ""} for c in table_rows("Springs (finger-driven and “alive” things)") if len(c) >= 4]
    transitions = []
    for c in table_rows("Page transitions"):
        if len(c) >= 4:
            transitions.append({"id": c[0].strip("`"), "enter": c[1], "exit": c[2], "use": c[3]})
    gestures = [{"token": c[0].strip("`"), "value": c[1]} for c in table_rows("Gesture thresholds (same on every screen)") if len(c) >= 2]
    haptics = [{"type": c[0], "when": c[1]} for c in table_rows("Haptics") if len(c) >= 2]

    return {
        "revision": sm.get("meta", {}).get("revision", ""),
        "summary": sm.get("meta", {}).get("summary", ""),
        "tiers": tiers,
        "durations": durations,
        "easings": easings,
        "springs": springs,
        "transitions": transitions,
        "gestures": gestures,
        "haptics": haptics,
        "patterns": patterns,
        "chapters": sm.get("chapters", []),
        "screens": {s["s"]: s for s in sm.get("screens", [])},
        "source": "docs/motion/ in nelsonmamudu/GSU-Connect",
    }


WIRED = {
    "02": {"file": "src/lib/signupMotion.ts", "rows": (35, 42), "note": "signupMotion.ts (the chapter motion pack runs on rows 35–42)."},
    "03": {"file": "src/lib/feedMotion.ts", "rows": None, "note": "feedMotion.ts (chapter motion pack, rows 57–68)."},
    "04": {"file": "src/lib/homeMotion.ts", "rows": (69, 73), "note": "homeMotion.ts (the chapter motion pack runs on rows 69–73)."},
    "14": {"file": "src/lib/marketMotion.ts", "rows": None, "note": "marketMotion.ts (chapter motion pack)."},
    "15": {"file": "src/lib/profileMotion.ts", "rows": None, "note": "profileMotion.ts (chapter motion pack)."},
    "16": {"file": "src/lib/notifsMotion.ts", "rows": None, "note": "notifsMotion.ts (chapter motion pack)."},
    "17": {"file": "src/lib/settingsMotion.ts", "rows": None, "note": "settingsMotion.ts (chapter motion pack)."},
    "18": {"file": "src/lib/statesMotion.ts", "rows": None, "note": "statesMotion.ts (chapter motion pack)."},
    "19": {"file": "src/lib/adminMotion.ts", "rows": None, "note": "adminMotion.ts (chapter motion pack)."},
    "20": {"file": "src/lib/staffMotion.ts", "rows": None, "note": "staffMotion.ts (chapter motion pack)."},
}


def wired_for(chapter: str, p: int):
    w = WIRED.get(chapter)
    if not w:
        return False, "Not wired yet: no chapter motion file is in src/lib, and the chapter README does not record wiring."
    lo, hi = w["rows"] if w["rows"] else (0, 9999)
    if lo <= p <= hi:
        return True, f"Wired in {w['note']}"
    return False, f"Not wired yet: {w['file']} covers rows {lo}–{hi} only."


def load_side_g_ids(side: Path):
    data = read_json(side / "site" / "data.json")
    g = set()
    for ch in data.get("chapters", []):
        for topic in ch.get("topics", []):
            for step in topic.get("w", []):
                g.update((step.get("c") or {}).get("G", []))
    return g


def convert_webp(src: Path, dst: Path, quality=76):
    from PIL import Image
    dst.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(src).convert("RGB")
    im.save(dst, "WEBP", quality=quality, method=4)


def build_assets(gsu: Path, side: Path, out: Path, door_screens, fresh, side_g):
    design_dir = out / "i" / "design"
    app_dir = out / "i" / "app"
    design_dir.mkdir(parents=True, exist_ok=True)
    app_dir.mkdir(parents=True, exist_ok=True)
    side_i = side / "site" / "i"
    stats = {"design": 0, "app_side": 0, "app_fresh": 0, "sheets": 0, "missing_app": 0}
    for s in door_screens:
        p = s["p"]
        sid = s["id"]
        # Design images: already processed WebP from the side-by-side repo.
        for variant, src in {
            "375": side_i / "l" / "d" / f"{sid}.webp",
            "320": side_i / "s" / "d" / f"{sid}.webp",
            "375-dark": side_i / "d" / "l" / "d" / f"{sid}.webp",
            "320-dark": side_i / "d" / "s" / "d" / f"{sid}.webp",
        }.items():
            if src.exists():
                shutil.copyfile(src, design_dir / f"{p}-{variant}.webp")
                stats["design"] += 1
        # App captures: side-by-side WebP first, then fresh design-vs-app PNGs.
        f = fresh.get(p)
        targets = {
            "375": (side_i / "l" / "g" / f"{sid}.webp", side_i / "d" / "l" / "g" / f"{sid}.webp"),
            "320": (side_i / "s" / "g" / f"{sid}.webp", side_i / "d" / "s" / "g" / f"{sid}.webp"),
        }
        if sid in side_g:
            # Light and dark side images.
            for variant, (light, dark) in targets.items():
                if light.exists():
                    shutil.copyfile(light, app_dir / f"{p}-{variant}.webp")
                    stats["app_side"] += 1
                if dark.exists():
                    shutil.copyfile(dark, app_dir / f"{p}-{variant}-dark.webp")
                    stats["app_side"] += 1
        # Fill anything missing from the fresh capture.
        if f:
            for variant, info in f["variants"].items():
                dst = app_dir / f"{p}-{variant}.webp"
                if not dst.exists():
                    convert_webp(info["path"], dst, quality=78)
                    stats["app_fresh"] += 1
            if f["sheet"]:
                convert_webp(f["sheet"]["path"], app_dir / f"{p}-sheet.webp", quality=74)
                stats["sheets"] += 1
        if not any((app_dir / f"{p}-{v}.webp").exists() for v in ("375", "375-dark", "320", "320-dark")):
            stats["missing_app"] += 1
    return stats


def assets_for(p: int, out: Path):
    def rel(path: Path):
        return path.relative_to(out).as_posix() if path.exists() else None
    design = {v: rel(out / "i" / "design" / f"{p}-{v}.webp") for v in ("375", "375-dark", "320", "320-dark")}
    app = {v: rel(out / "i" / "app" / f"{p}-{v}.webp") for v in ("375", "375-dark", "320", "320-dark")}
    sheet = rel(out / "i" / "app" / f"{p}-sheet.webp")
    return {"design": design, "app": app, "sheet": sheet}


def build_data(gsu: Path, side: Path, out: Path, door, fresh, motion, asset_stats):
    screens = door["screens"]
    flows = {f["num"]: f for f in door["flows"]}
    motion_ch = {c["id"]: c for c in motion["chapters"]}
    side_g = load_side_g_ids(side)

    # Motion doc file per chapter
    md_dir = gsu / "docs" / "motion" / "04-screen-motion"
    md_files = {}
    if md_dir.is_dir():
        for name in sorted(os.listdir(md_dir)):
            m = re.match(r"^(\d{2})-(.+)\.md$", name)
            if m:
                md_files[m.group(1)] = f"docs/motion/04-screen-motion/{name}"

    chapters = []
    for f in door["flows"]:
        num = f["num"]
        mc = motion_ch.get(num, {})
        chapters.append({
            "num": num,
            "id": f["id"],
            "title": f["title"],
            "blurb": f.get("blurb", ""),
            "bench": f.get("bench", ""),
            "tier": mc.get("tier", ""),
            "signature": mc.get("sig", ""),
            "rules": mc.get("rules", []),
            "motionDoc": md_files.get(num, ""),
        })

    # Status is the single editable file. Every entry is derived from the fresh capture
    # plus the chapter README evidence; the rules are kept here for the record.
    approved_rows = set(range(1, 74)) - {68}
    waiting_chapters = {f"{i:02d}" for i in range(14, 21)}
    status_rows = {}
    for s in screens:
        p = s["p"]
        ch = s["chapter"]
        sid = s["id"]
        f = fresh.get(p)
        has_fresh = bool(f and all(k in f["variants"] for k in ("375", "375-dark", "320", "320-dark")) and f["sheet"])
        has_side = sid in side_g
        if p in approved_rows and has_fresh:
            st, note = "approved", "Signed off. Row is in 1–73 (row 68 is parked); fresh app capture and six-panel sheet are in comparison/design-vs-app/."
        elif p == 68:
            st, note = "waiting", "Parked. Built and captured with a six-panel sheet, but not signed off (row 68 is excluded from 1–73)."
        elif ch == "04" and p > 73 and has_fresh:
            st, note = "waiting", "Chapter 04 row after 73. Built and captured with a six-panel sheet; waiting for sign-off."
        elif ch in waiting_chapters and has_fresh:
            st, note = "waiting", f"Chapter {ch} was built by a code chat and is on main. Fresh app capture and six-panel sheet exist; waiting for sign-off."
        elif ch == "02" and p > 73 and has_fresh:
            st, note = "waiting", "Chapter 02 tail page. Built, captured with a six-panel sheet; waiting for sign-off."
        else:
            st = "not_done"
            if ch in {"05", "06", "07", "08", "09", "10", "11", "12", "13", "21", "22"}:
                if has_fresh:
                    note = f"Chapter {ch} is not done yet. A fresh capture exists, but the chapter is outside the built set."
                elif has_side:
                    note = f"no app capture yet (chapter {ch} is not done; only an old side-by-side capture exists)."
                else:
                    note = f"no app capture yet (chapter {ch} is not done)."
            else:
                note = "no app capture yet"
        status_rows[str(p)] = {"id": sid, "chapter": ch, "status": st, "note": note, "fresh_capture": has_fresh, "fresh_folder": f["folder"] if f else None}

    # Screens data
    out_screens = []
    for s in screens:
        p = s["p"]
        ms = motion["screens"].get(s["id"], {})
        wired, wired_note = wired_for(s["chapter"], p)
        out_screens.append({
            "p": p,
            "id": s["id"],
            "name": s["name"],
            "chapter": s["chapter"],
            "chapterTitle": s["chapterTitle"],
            "state": s.get("state", ""),
            "desc": s.get("desc", ""),
            "notes": s.get("notes", []),
            "verdict": s.get("verdict", ""),
            "motion": {
                "tier": ms.get("tier") or motion_ch.get(s["chapter"], {}).get("tier", ""),
                "kind": ms.get("k", ""),
                "enter": ms.get("i", ""),
                "exit": ms.get("o", ""),
                "patterns": ms.get("m", []),
                "notes": [a[0] for a in ms.get("a", []) if a and a[0]],
                "wired": wired,
                "wiredNote": wired_note,
            },
            "assets": assets_for(p, out),
            "capture": {
                "fresh": bool(fresh.get(p)),
                "folder": fresh[p]["folder"] if fresh.get(p) else None,
                "sheet": bool(fresh.get(p) and fresh[p]["sheet"]),
            },
        })

    write_json(out / "data" / "screens.json", out_screens)
    write_json(out / "data" / "status.json", {
        "note": "Per-row status. Edit status to approved, waiting or not_done, and edit note as needed. Counts on the site are computed from this file.",
        "statuses": [
            {"id": "approved", "name": "Done and approved"},
            {"id": "waiting", "name": "Done, waiting for approval"},
            {"id": "not_done", "name": "Not done yet"},
        ],
        "rows": status_rows,
    })
    write_json(out / "data" / "chapters.json", {
        "source": "docs/door-book/ (flows and screens) and docs/motion/ (chapter tiers, signatures, rules)",
        "chapters": chapters,
    })
    write_json(out / "data" / "motion.json", {
        "revision": motion["revision"],
        "summary": motion["summary"],
        "source": motion["source"],
        "tiers": motion["tiers"],
        "durations": motion["durations"],
        "easings": motion["easings"],
        "springs": motion["springs"],
        "transitions": motion["transitions"],
        "gestures": motion["gestures"],
        "haptics": motion["haptics"],
        "patterns": motion["patterns"],
    })
    return out_screens, status_rows


def make_zip(zip_path: Path, root: Path, files):
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for f in files:
            f = Path(f)
            z.write(f, f.relative_to(root).as_posix())


def build_zips(gsu: Path, out: Path, everything=True):
    dl = out / "downloads"
    dl.mkdir(parents=True, exist_ok=True)
    # Motion pack: docs/motion in GSU-Connect
    motion_root = gsu / "docs" / "motion"
    motion_files = [p for p in motion_root.rglob("*") if p.is_file()]
    make_zip(dl / "gsu-connect-motion-pack.zip", gsu, motion_files)
    # Door Book materials: docs/door-book in GSU-Connect
    door_root = gsu / "docs" / "door-book"
    door_files = [p for p in door_root.rglob("*") if p.is_file()]
    make_zip(dl / "door-book-materials.zip", gsu, door_files)
    # PDF
    pdf = gsu / "comparison" / "design-vs-app" / "design-vs-app.pdf"
    shutil.copyfile(pdf, dl / "design-against-the-app.pdf")
    sizes = {}
    for name in ("gsu-connect-motion-pack.zip", "door-book-materials.zip", "design-against-the-app.pdf"):
        sizes[name] = (dl / name).stat().st_size
    if everything:
        # one zip holding everything this site shows: images, PDF, data files
        files = [dl / "design-against-the-app.pdf"]
        for sub in ("i", "data"):
            files += [p for p in (out / sub).rglob("*") if p.is_file()]
        files += [out / "index.html", out / "app.css", out / "app.js"]
        target = dl / "gsu-connect-everything.zip"
        make_zip(target, out, files)
        sizes["gsu-connect-everything.zip"] = target.stat().st_size
    return sizes


def write_downloads_json(out: Path, sizes):
    dl = out / "downloads"
    all_zip = dl / "gsu-connect-everything.zip"
    in_git = all_zip.exists() and all_zip.stat().st_size <= 90 * 1024 * 1024
    items = [
        {
            "id": "motion-pack",
            "name": "Motion pack",
            "file": "downloads/gsu-connect-motion-pack.zip",
            "size": sizes.get("gsu-connect-motion-pack.zip", (dl / "gsu-connect-motion-pack.zip").stat().st_size if (dl / "gsu-connect-motion-pack.zip").exists() else 0),
            "note": "docs/motion from GSU-Connect: the pattern library, tokens, per-chapter screen motion, QA checklist and demos.",
            "in_git": True,
        },
        {
            "id": "door-book",
            "name": "The Door Book materials",
            "file": "downloads/door-book-materials.zip",
            "size": sizes.get("door-book-materials.zip", (dl / "door-book-materials.zip").stat().st_size if (dl / "door-book-materials.zip").exists() else 0),
            "note": "docs/door-book from GSU-Connect: the 667-screen book, chapter notes, frames, registry and specs.",
            "in_git": True,
        },
        {
            "id": "pdf",
            "name": "Design against the app (PDF)",
            "file": "downloads/design-against-the-app.pdf",
            "size": sizes.get("design-against-the-app.pdf", (dl / "design-against-the-app.pdf").stat().st_size if (dl / "design-against-the-app.pdf").exists() else 0),
            "note": "The comparison PDF from comparison/design-vs-app/ in GSU-Connect.",
            "in_git": True,
        },
        {
            "id": "everything",
            "name": "Everything this site shows (one zip)",
            "file": "downloads/gsu-connect-everything.zip",
            "size": sizes.get("gsu-connect-everything.zip", all_zip.stat().st_size if all_zip.exists() else 0),
            "note": "The Door Book designs, the GSU Connect app captures, the six-panel sheets and the Design against the app PDF in one zip.",
            "in_git": in_git,
            "too_big": not in_git,
        },
    ]
    write_json(out / "data" / "downloads.json", {"downloads": items})


def check_links(links):
    out = []
    for item in links:
        url = item["url"]
        try:
            res = subprocess.run(["curl", "-s", "-o", "/dev/null", "-L", "-w", "%{http_code}", "--max-time", "25", "-A", "Mozilla/5.0", url], capture_output=True, text=True, timeout=35)
            code = int(res.stdout.strip() or 0)
        except Exception:
            code = 0
        item = dict(item)
        item["status"] = code
        out.append(item)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gsu", required=True)
    ap.add_argument("--side", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--assets", action="store_true")
    ap.add_argument("--zips", action="store_true")
    ap.add_argument("--links", action="store_true")
    args = ap.parse_args()
    gsu, side, out = Path(args.gsu), Path(args.side), Path(args.out)
    door = read_json(gsu / "docs" / "door-book" / "door-book.json")
    fresh = fresh_captures(gsu)
    motion = parse_motion(gsu)
    stats = {"design": 0, "app_side": 0, "app_fresh": 0, "sheets": 0, "missing_app": 0}
    if args.assets:
        stats = build_assets(gsu, side, out, door["screens"], fresh, load_side_g_ids(side))
        print("assets:", stats)
    screens, statuses = build_data(gsu, side, out, door, fresh, motion, stats)
    print("screens:", len(screens), "statuses:", collections.Counter(v["status"] for v in statuses.values()))
    if args.zips:
        sizes = build_zips(gsu, out)
        print("zip sizes:", sizes)
        write_downloads_json(out, sizes)
    elif not (out / "data" / "downloads.json").exists():
        write_downloads_json(out, {})
    if args.links:
        links_file = out / "data" / "links.json"
        if links_file.exists():
            data = read_json(links_file)
            data["links"] = check_links(data["links"])
            write_json(links_file, data)
            for l in data["links"]:
                print(l["status"], l["url"])


if __name__ == "__main__":
    main()
