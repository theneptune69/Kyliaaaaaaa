#!/usr/bin/env python3
"""Build gallery-manifest.json for Kylia's birthday sanctuary."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

PATTERN = re.compile(r"^kylia(\d+)\.(jpe?g|png|webp)$", re.IGNORECASE)


def scan_photos(root: Path, photos_dir: Path) -> list[dict]:
    found: dict[int, dict] = {}
    search_dirs = [
        (photos_dir, f"{photos_dir.name}/"),
        (root, ""),
    ]
    for directory, prefix in search_dirs:
        if not directory.exists() or not directory.is_dir():
            continue
        for entry in directory.iterdir():
            if not entry.is_file():
                continue
            match = PATTERN.match(entry.name)
            if not match:
                continue
            idx = int(match.group(1))
            if idx not in found:
                found[idx] = {
                    "index": idx,
                    "filename": entry.name,
                    "path": f"{prefix}{entry.name}",
                    "caption": f"Frame {idx:02d}",
                }
    return [found[k] for k in sorted(found)]


def main() -> None:
    parser = argparse.ArgumentParser(description="Scan kyliaN.jpg photos and write gallery-manifest.json")
    parser.add_argument("--root", type=Path, default=Path("."), help="Repository root directory")
    parser.add_argument("--photos-dir", type=Path, default=None, help="Optional photos subfolder")
    parser.add_argument("--output", type=Path, default=None, help="Output JSON path")
    parser.add_argument("--min-slots", type=int, default=6, help="Minimum slots if no files exist yet")
    args = parser.parse_args()

    root = args.root.resolve()
    photos_dir = args.photos_dir or (root / "photos")
    output = args.output or (root / "gallery-manifest.json")

    photos = scan_photos(root, photos_dir)
    if not photos:
        photos = [
            {
                "index": i,
                "filename": f"kylia{i}.jpg",
                "path": f"photos/kylia{i}.jpg",
                "caption": f"Frame {i:02d}",
            }
            for i in range(1, args.min_slots + 1)
        ]

    payload = {
        "subject": "Kylia",
        "audio": "kylia-song.mp3",
        "count": len(photos),
        "photos": photos,
    }
    output.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {output} with {len(photos)} photo entries.")


if __name__ == "__main__":
    main()
