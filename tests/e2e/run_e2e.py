#!/usr/bin/env python3
"""Unified CLI runner for NationIQ (Global Brain Arena) 4-tier Playwright E2E suite."""

from __future__ import annotations

import argparse
import inspect
import os
import sys
import time
import traceback
from typing import Callable

# Ensure tests/e2e is importable regardless of CWD
E2E_DIR = os.path.dirname(os.path.abspath(__file__))
if E2E_DIR not in sys.path:
    sys.path.insert(0, E2E_DIR)

from playwright.sync_api import sync_playwright  # noqa: E402

from helpers import create_isolated_context, launch_browser  # noqa: E402
import test_tier1_features  # noqa: E402
import test_tier2_boundaries  # noqa: E402
import test_tier3_cross_feature  # noqa: E402
import test_tier4_journeys  # noqa: E402
import test_tier5_adversarial  # noqa: E402

TIER_MODULES = {
    "1": ("Tier 1 — Core Feature Coverage", test_tier1_features),
    "2": ("Tier 2 — Boundary & Corner Cases", test_tier2_boundaries),
    "3": ("Tier 3 — Cross-Feature Combinations", test_tier3_cross_feature),
    "4": ("Tier 4 — Real-World Player Journeys", test_tier4_journeys),
    "5": ("Tier 5 — Adversarial & Regression Hardening", test_tier5_adversarial),
}


def discover_tests(module) -> list[tuple[str, Callable]]:
    """Return all top-level test_* functions defined in the module in source order."""
    funcs: list[tuple[int, str, Callable]] = []
    for name, obj in inspect.getmembers(module, inspect.isfunction):
        if name.startswith("test_") and obj.__module__ == module.__name__:
            _, lineno = inspect.getsourcelines(obj)
            funcs.append((lineno, name, obj))
    funcs.sort(key=lambda item: item[0])
    return [(name, fn) for _, name, fn in funcs]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run NationIQ 4-tier opaque-box Playwright E2E test suite."
    )
    parser.add_argument(
        "--tier",
        choices=["1", "2", "3", "4", "5", "all"],
        default="all",
        help="Which tier to run (1, 2, 3, 4, 5, or all). Default: all",
    )
    parser.add_argument(
        "--base-url",
        default="http://localhost:3000",
        help="Base URL of the running Next.js app. Default: http://localhost:3000",
    )
    args = parser.parse_args()

    selected_tiers = ["1", "2", "3", "4", "5"] if args.tier == "all" else [args.tier]

    total = 0
    passed = 0
    failed = 0
    failures: list[tuple[str, str, str]] = []

    print(f"NationIQ E2E Suite | base_url={args.base_url} | tier={args.tier}")
    print("=" * 72)

    with sync_playwright() as p:
        browser = launch_browser(p)
        try:
            for tier_key in selected_tiers:
                tier_title, module = TIER_MODULES[tier_key]
                tests = discover_tests(module)
                print(f"\n[{tier_title}] ({len(tests)} tests)")
                print("-" * 72)

                for test_name, test_fn in tests:
                    total += 1
                    context, page, collector = create_isolated_context(browser)
                    t0 = time.monotonic()
                    try:
                        test_fn(page, args.base_url, collector)
                        elapsed = time.monotonic() - t0
                        passed += 1
                        print(f"  PASS  {test_name} ({elapsed:.2f}s)")
                    except Exception as exc:
                        elapsed = time.monotonic() - t0
                        failed += 1
                        tb = traceback.format_exc()
                        print(f"  FAIL  {test_name} ({elapsed:.2f}s) -> {exc}")
                        failures.append((tier_key, test_name, tb))
                    finally:
                        context.close()
        finally:
            browser.close()

    print("\n" + "=" * 72)
    print(f"Summary: {passed}/{total} passed, {failed} failed")

    if failures:
        print("\nFailure Details:")
        for tier_key, test_name, tb in failures:
            print(f"\n--- [Tier {tier_key}] {test_name} ---")
            print(tb.rstrip())
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
