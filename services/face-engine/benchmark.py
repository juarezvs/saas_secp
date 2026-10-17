"""Measure real supplied captures. This is not an accuracy or anti-spoof certification."""
import argparse
import json
import platform
import statistics
import time
from pathlib import Path

import cv2

from engine.models import load_manifest
from engine.pipeline import Pipeline


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--one", type=Path, required=True)
    parser.add_argument("--two", type=Path, required=True)
    parser.add_argument("--four", type=Path, required=True)
    parser.add_argument("--iterations", type=int, default=30)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not 5 <= args.iterations <= 300:
        raise ValueError("Iterations must be between 5 and 300")
    pipeline = Pipeline(load_manifest(args.manifest))
    rows = []
    for count, path in [(1, args.one), (2, args.two), (4, args.four)]:
        image = cv2.imread(str(path))
        if image is None or max(image.shape[:2]) > 1920:
            raise ValueError("Supply authorized captures no larger than 1920px")
        results, wall, cpu = None, [], []
        for _ in range(args.iterations):
            start, start_cpu = time.perf_counter(), time.process_time()
            results = pipeline.extract(image)
            wall.append((time.perf_counter() - start) * 1000)
            cpu.append((time.process_time() - start_cpu) * 1000)
        if len(results) != count:
            raise RuntimeError(f"Expected {count} faces but detected {len(results)}; do not fabricate this scenario")
        rows.append({"faces": count, "iterations": args.iterations, "latencyP50Ms": statistics.median(wall),
                     "latencyP95Ms": sorted(wall)[round(.95 * (len(wall) - 1))], "meanCpuMs": statistics.mean(cpu),
                     "padStates": sorted({f["pad"] for f in results}), "qualityAccepted": sum(f["quality"]["accepted"] for f in results)})
    report = {"schemaVersion": 1, "modelVersion": pipeline.version, "padVersion": pipeline.pad.version,
              "platform": platform.system(), "processor": platform.machine(), "opencv": cv2.__version__,
              "cpuThreads": 1, "scenarios": rows, "limitations": ["No temporal tracking, network or official-mark latency measured", "No APCER/BPCER or biometric accuracy established", "Memory/native allocations require external process metrics", "Images and subject identifiers intentionally omitted"]}
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("Benchmark saved without images or embeddings")


if __name__ == "__main__":
    main()
