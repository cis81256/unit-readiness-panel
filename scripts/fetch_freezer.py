#!/usr/bin/env python3
"""
殯儀館冷凍櫃即時量能爬蟲與統計腳本
依據：殯儀館監測規格.md

合規聲明：
- 嚴禁儲存、紀錄或輸出任何往生者姓名、禮儀社聯絡電話或原始 HTML。
- 所有解析均於記憶體內直接彙整為去識別化之純統計數據（total / occupied / available / occupancy_rate）。
"""

from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests
from bs4 import BeautifulSoup

# 專案根目錄與輸出路徑
ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "public" / "data" / "freezer_status.json"

TZ_TW = timezone(timedelta(hours=8))

# 多館擴充設定陣列（日後新增新竹、新北等場館，直接擴充此清單即可）
FACILITIES: list[dict[str, Any]] = [
    {
        "id": "taoyuan-main",
        "facility": "桃園市政府殯葬管理所－桃園館",
        "region": "桃園市・桃園區",
        "url": "https://taoyuanfuneral.tycg.gov.tw/Qdata/taoyuan-page7.aspx",
        "parser": "taoyuan_aspx_table",
        "cremator_count": 12,
        "daily_cremation_capacity": 48,
        "phone": "(03) 325-1569",
        "video_room_url": "https://meet.jit.si/ProjectS1-Mortuary-Taoyuan",
    },
    {
        "id": "taoyuan-chungli",
        "facility": "桃園市政府殯葬管理所－中壢館",
        "region": "桃園市・中壢區",
        "url": "https://taoyuanfuneral.tycg.gov.tw/Qdata/chungli-page7.ASPX",
        "parser": "taoyuan_aspx_table",
        "cremator_count": 10,
        "daily_cremation_capacity": 40,
        "phone": "(03) 452-2944",
        "video_room_url": "https://meet.jit.si/ProjectS1-Mortuary-Chungli",
    },
]

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
}


def parse_taoyuan_aspx_table(html_text: str) -> tuple[int, int]:
    """
    解析桃園殯葬所 ASP.NET WebForms 靜態 HTML 表格。
    - 以 3 位數純數字櫃號（Regex: \\d{3}）作為 key 去重，解決電腦版／手機版雙重渲染問題。
    - 同櫃號若任一處顯示有人使用，即判定為已使用。
    - 僅回傳 (total, occupied)，不保留任何個資文字。
    """
    soup = BeautifulSoup(html_text, "html.parser")
    lockers: dict[str, bool] = {}

    for row in soup.find_all("tr"):
        cells = [cell.get_text(strip=True) for cell in row.find_all(["th", "td"], recursive=False)]
        for i in range(0, len(cells) - 1, 2):
            locker_id = cells[i]
            status_text = cells[i + 1]
            if re.fullmatch(r"\d{3}", locker_id):
                is_occupied = len(status_text) > 0
                lockers[locker_id] = lockers.get(locker_id, False) or is_occupied

    total = len(lockers)
    occupied = sum(1 for used in lockers.values() if used)
    return total, occupied


PARSERS = {
    "taoyuan_aspx_table": parse_taoyuan_aspx_table,
}


def load_previous_records(path: Path) -> dict[str, dict[str, Any]]:
    """讀取既有 JSON 檔案，建立 facility_id -> record 對照表以供容錯保留。"""
    if not path.exists():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        prev_map: dict[str, dict[str, Any]] = {}
        if isinstance(raw, dict):
            if isinstance(raw.get("facilities"), list):
                for item in raw["facilities"]:
                    if isinstance(item, dict):
                        key = str(item.get("id") or item.get("facility") or "")
                        if key:
                            prev_map[key] = item
            elif raw.get("facility"):
                prev_map[str(raw["facility"])] = raw
        return prev_map
    except Exception:
        return {}


def fetch_single_facility(
    cfg: dict[str, Any],
    previous: dict[str, Any] | None,
    now_iso: str,
) -> dict[str, Any]:
    """抓取單一館別冷凍櫃數據；失敗或 total == 0 時保留原本有效數據並標記 status='error'。"""
    base_meta = {
        "cremator_count": int(cfg.get("cremator_count", 0)),
        "daily_cremation_capacity": int(cfg.get("daily_cremation_capacity", 0)),
        "phone": str(cfg.get("phone", "")),
        "video_room_url": str(cfg.get("video_room_url", "")),
    }
    parser_fn = PARSERS.get(str(cfg.get("parser", "")))
    total = 0
    occupied = 0
    fetch_ok = False

    if parser_fn is not None:
        try:
            resp = requests.get(cfg["url"], headers=HEADERS, timeout=20)
            resp.raise_for_status()
            resp.encoding = resp.apparent_encoding or "utf-8"
            total, occupied = parser_fn(resp.text)
            if total > 0:
                fetch_ok = True
        except Exception as exc:
            print(
                f"[WARN] 抓取失敗 ({cfg['facility']}): {type(exc).__name__}",
                file=sys.stderr,
            )

    if fetch_ok:
        available = max(0, total - occupied)
        occupancy_rate = round((occupied / total) * 100, 1)
        return {
            "id": cfg["id"],
            "facility": cfg["facility"],
            "region": cfg.get("region", ""),
            "source_url": cfg["url"],
            "updated_at": now_iso,
            "status": "ok",
            "total": total,
            "occupied": occupied,
            "available": available,
            "occupancy_rate": occupancy_rate,
            **base_meta,
        }

    # 容錯保護：保留先前有效數值，僅將 status 設為 "error"
    if previous and int(previous.get("total", 0)) > 0:
        return {
            "id": cfg["id"],
            "facility": cfg["facility"],
            "region": cfg.get("region", previous.get("region", "")),
            "source_url": cfg["url"],
            "updated_at": previous.get("updated_at", now_iso),
            "last_attempt_at": now_iso,
            "status": "error",
            "total": int(previous.get("total", 0)),
            "occupied": int(previous.get("occupied", 0)),
            "available": int(previous.get("available", 0)),
            "occupancy_rate": float(previous.get("occupancy_rate", 0.0)),
            **base_meta,
        }

    return {
        "id": cfg["id"],
        "facility": cfg["facility"],
        "region": cfg.get("region", ""),
        "source_url": cfg["url"],
        "updated_at": now_iso,
        "status": "error",
        "total": 0,
        "occupied": 0,
        "available": 0,
        "occupancy_rate": 0.0,
        **base_meta,
    }


def main() -> int:
    now_iso = datetime.now(TZ_TW).replace(microsecond=0).isoformat()
    prev_map = load_previous_records(OUTPUT_PATH)

    results: list[dict[str, Any]] = []
    for cfg in FACILITIES:
        prev = prev_map.get(cfg["id"]) or prev_map.get(cfg["facility"])
        rec = fetch_single_facility(cfg, prev, now_iso)
        results.append(rec)

    payload: dict[str, Any] = {
        "updated_at": now_iso,
        "facilities": results,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = OUTPUT_PATH.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(tmp_path, OUTPUT_PATH)

    for r in results:
        print(
            f"[{r['status'].upper()}] {r['facility']} | "
            f"總櫃: {r['total']} / 已用: {r['occupied']} / 空櫃: {r['available']} "
            f"({r['occupancy_rate']}%) | 更新: {r['updated_at']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
