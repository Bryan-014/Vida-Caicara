"""Summarize a line-oriented Chrome DevTools trace without loading it all into RAM.

Usage: python3 tools/analyze_chrome_trace.py /path/to/performance
"""
from __future__ import annotations

from collections import Counter, defaultdict
import gzip
import json
import sys


def events(path: str):
    opener = gzip.open if open(path, "rb").read(2) == b"\x1f\x8b" else open
    with opener(path, "rt") as source:
        for line in source:
            raw = line.strip().rstrip(",")
            if raw.startswith("{") and '"ph"' in raw:
                yield json.loads(raw)


def main(path: str):
    threads = {}
    profiles = {}
    chunks = defaultdict(list)
    tasks = []
    categories = Counter()
    for event in events(path):
        name = event.get("name")
        if name == "thread_name":
            threads[(event["pid"], event["tid"])] = event.get("args", {}).get("name")
        elif name == "Profile":
            profiles[event["id"]] = event
        elif name == "ProfileChunk":
            chunks[event["id"]].append(event)
        elif name == "RunTask":
            tasks.append(event)
        elif name in ("UpdateLayoutTree", "Layout", "Paint", "MajorGC", "MinorGC", "V8.GC_SCAVENGER", "FunctionCall", "Commit"):
            categories[name] += event.get("dur", 0)

    main_threads = {key for key, value in threads.items() if value == "CrRendererMain"}
    main_tasks = sorted((task for task in tasks if (task["pid"], task["tid"]) in main_threads), key=lambda t: t["ts"])
    print("main_threads", sorted(main_threads))
    print("task_counts", {str(limit): sum(task.get("dur", 0) >= limit * 1000 for task in main_tasks) for limit in (50, 250, 1000)})
    print("tasks_over_1s_ms", round(sum(task["dur"] for task in main_tasks if task.get("dur", 0) >= 1_000_000) / 1000, 1))
    print("longest_tasks_ms", [(round(task["ts"] / 1e6, 3), round(task["dur"] / 1000, 1)) for task in sorted(main_tasks, key=lambda t: t.get("dur", 0), reverse=True)[:15]])
    print("other_event_duration_ms", {name: round(value / 1000, 1) for name, value in categories.items()})

    for profile_id, profile in profiles.items():
        if (profile["pid"], profile["tid"]) not in main_threads:
            continue
        nodes = {}
        samples = []
        for chunk in chunks[profile_id]:
            data = chunk["args"]["data"]
            nodes.update({node["id"]: node for node in data["cpuProfile"].get("nodes", [])})
            samples.extend(zip(data["cpuProfile"].get("samples", []), data.get("timeDeltas", [])))
        own = Counter()
        inclusive = Counter()
        timestamp = profile["args"]["data"]["startTime"]
        long_task_own = Counter()
        long_task_self = defaultdict(Counter)
        long_task_frames = defaultdict(Counter)
        task_index = 0
        for node_id, delta in samples:
            timestamp += delta
            node = nodes.get(node_id)
            if node is None:
                continue
            frame = node["callFrame"]
            key = (frame.get("functionName", ""), frame.get("url", ""))
            own[key] += delta
            while task_index < len(main_tasks) and main_tasks[task_index]["ts"] + main_tasks[task_index].get("dur", 0) < timestamp:
                task_index += 1
            in_long_task = task_index < len(main_tasks) and main_tasks[task_index]["ts"] <= timestamp and main_tasks[task_index].get("dur", 0) >= 1_000_000
            if in_long_task:
                long_task_own[key] += delta
                long_task_self[task_index][key[0]] += delta
            seen = set()
            seen_frames = set()
            while node and node["id"] not in seen:
                seen.add(node["id"])
                frame = node["callFrame"]
                frame_key = (frame.get("functionName", ""), frame.get("url", ""))
                if frame_key not in seen_frames:
                    inclusive[frame_key] += delta
                    if in_long_task:
                        long_task_frames[task_index][frame_key[0]] += delta
                    seen_frames.add(frame_key)
                node = nodes.get(node.get("parent"))
        def show(counter, limit=30):
            return [(name or "(anonymous)", round(us / 1000, 1), url.rsplit("/", 1)[-1][:65]) for (name, url), us in counter.most_common(limit)]
        print("profile", profile_id, "samples", len(samples), "total_sample_ms", round(sum(own.values()) / 1000, 1))
        print("top_self_ms", show(own))
        print("top_inclusive_ms", show(inclusive))
        print("long_task_self_ms", show(long_task_own))
        for name in ("createVegetationTreePositions", "distanceToRings", "segmentDistance", "pointInRing", "pointInArea", "SpatialBuildings", "DebugPanel", "MapSvg", "pump", "buildRoadNeighborhoods", "updateSpatialSnapshot"):
            values = [(url, microseconds) for (function, url), microseconds in inclusive.items() if function == name]
            print("target_inclusive_ms", name, round(sum(value for _, value in values) / 1000, 1))
        for index, task in enumerate(main_tasks):
            if task.get("dur", 0) < 1_000_000:
                continue
            frames = long_task_frames[index]
            print("long_task", round((task["ts"] - main_tasks[0]["ts"]) / 1e6, 3), round(task["dur"] / 1000, 1),
                  {name: round(frames[name] / 1000, 1) for name in ("createVegetationTreePositions", "SpatialBuildings", "MapSvg", "DebugPanel", "buildRoadNeighborhoods")},
                  [(name, round(us / 1000, 1)) for name, us in long_task_self[index].most_common(6)])


if __name__ == "__main__":
    main(sys.argv[1])
