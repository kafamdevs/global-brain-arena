"""Shared Playwright helpers for NationIQ (Global Brain Arena) E2E tests."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from typing import Callable, Iterable
from playwright.sync_api import (
    Browser,
    BrowserContext,
    ConsoleMessage,
    Error as PlaywrightError,
    Locator,
    Page,
    Playwright,
    Response,
    TimeoutError as PlaywrightTimeoutError,
)

CHROME_PATH = "/usr/bin/google-chrome"
DEFAULT_VIEWPORT = {"width": 1280, "height": 900}
DEFAULT_PERMISSIONS = ["clipboard-read", "clipboard-write"]


@dataclass
class ErrorCollector:
    """Collects uncaught page errors, console.error messages, and HTTP >= 500 responses."""

    page_errors: list[str] = field(default_factory=list)
    console_errors: list[str] = field(default_factory=list)
    http_errors: list[str] = field(default_factory=list)

    def _on_console(self, msg: ConsoleMessage) -> None:
        if msg.type != "error":
            return
        loc_url = (msg.location or {}).get("url", "")
        text = msg.text or ""
        # Ignore benign browser favicon 404 resource error
        if "/favicon.ico" in loc_url and "404" in text:
            return
        # Ignore benign Next.js dev HMR 404 resource error
        if ".webpack.hot-update.json" in loc_url and "404" in text:
            return
        detail = f"{text} (url={loc_url})" if loc_url else text
        self.console_errors.append(detail)

    def _on_response(self, response: Response) -> None:
        if response.status >= 500:
            self.http_errors.append(f"HTTP {response.status} {response.url}")

    def attach(self, page: Page) -> None:
        page.on("pageerror", lambda err: self.page_errors.append(str(err)))
        page.on("console", self._on_console)
        page.on("response", self._on_response)

    def assert_clean(self, context_label: str = "") -> None:
        prefix = f"[{context_label}] " if context_label else ""
        if self.page_errors:
            raise AssertionError(
                f"{prefix}Uncaught pageerror(s): {self.page_errors}"
            )
        if self.console_errors:
            raise AssertionError(
                f"{prefix}Console error(s): {self.console_errors}"
            )
        if self.http_errors:
            raise AssertionError(
                f"{prefix}HTTP >= 500 response(s): {self.http_errors}"
            )


def launch_browser(playwright: Playwright) -> Browser:
    """Launch Google Chrome in headless mode."""
    return playwright.chromium.launch(
        executable_path=CHROME_PATH,
        headless=True,
    )


def create_isolated_context(
    browser: Browser,
) -> tuple[BrowserContext, Page, ErrorCollector]:
    """Create a fresh BrowserContext with clipboard permissions and error listeners."""
    context = browser.new_context(
        viewport=DEFAULT_VIEWPORT,
        permissions=DEFAULT_PERMISSIONS,
    )
    page = context.new_page()
    page.set_default_timeout(15000)
    collector = ErrorCollector()
    collector.attach(page)
    return context, page, collector


def wait_for_hydrated(page: Page, timeout_ms: int = 15000) -> None:
    """Wait for DOM load, network idle, and visible main/h1/header after React hydration."""
    page.wait_for_load_state("domcontentloaded", timeout=timeout_ms)
    page.wait_for_load_state("networkidle", timeout=timeout_ms)
    page.locator("main, h1, header").first.wait_for(state="visible", timeout=timeout_ms)


def navigate(page: Page, base_url: str, path: str) -> None:
    """Navigate to a route and wait for network/hydration."""
    url = base_url.rstrip("/") + path
    page.goto(url, wait_until="domcontentloaded")
    wait_for_hydrated(page)


def wait_for_any_locator(
    page: Page,
    locators: Iterable,
    timeout_ms: int = 15000,
) -> int:
    """Poll until one of the given locators becomes visible; returns its index."""
    deadline = time.time() + timeout_ms / 1000.0
    locs = list(locators)
    while time.time() < deadline:
        for idx, loc in enumerate(locs):
            try:
                if loc.count() > 0 and loc.first.is_visible():
                    return idx
            except Exception:
                pass
        page.wait_for_timeout(150)
    raise PlaywrightTimeoutError(
        f"Timed out after {timeout_ms}ms waiting for any expected UI state"
    )


def _get_duel_container(page: Page) -> Locator:
    """Locate the active DuelArena playing container (with round counter X / Y)."""
    return page.locator("div.atlas-card").filter(
        has_text=re.compile(r"\d+\s*/\s*\d+")
    ).first


def _detect_round_format(page: Page, scope: Locator | None = None) -> str:
    """Detect the currently rendered question format from DOM elements."""
    root: Page | Locator = scope if scope is not None else page
    if root.locator('svg[viewBox="0 0 900 460"]').count() > 0 and (
        root.get_by_role("button", name=re.compile(r"Lock In Pin", re.I)).count() > 0
        or root.locator("text=/(?:Click|Tap) anywhere on the map/i").count() > 0
    ):
        return "geopin"

    if root.locator('input[type="range"]').count() > 0:
        return "guess"

    if root.locator(".grid button").count() > 0:
        # Distinguish logic vs trivia if badge/text is visible, else treat as trivia/logic
        if scope is not None:
            body_text = scope.inner_text()
        else:
            body_text = page.locator("main, [role='dialog'], body").first.inner_text()
        if re.search(r"\bLOGIC\b", body_text, re.I):
            return "logic"
        return "trivia"

    raise AssertionError("Unable to detect question format from rendered DOM")


def _click_map_center(page: Page, svg_locator: Locator | None = None) -> None:
    """Click near the center of the 900x460 WorldMap SVG."""
    if svg_locator is None:
        pin_container = (
            page.locator("div")
            .filter(has=page.locator('svg[viewBox="0 0 900 460"]'))
            .filter(has=page.get_by_role("button", name=re.compile(r"Lock In Pin", re.I)))
        )
        if pin_container.count() > 0:
            svg_locator = pin_container.last.locator('svg[viewBox="0 0 900 460"]').first
        else:
            svg_locator = page.locator('svg[viewBox="0 0 900 460"]').first

    box = None
    for attempt in range(3):
        try:
            svg_locator.wait_for(state="visible", timeout=10000)
            svg_locator.scroll_into_view_if_needed(timeout=5000)
            box = svg_locator.bounding_box()
            if box is not None and box["width"] > 0 and box["height"] > 0:
                break
        except (PlaywrightError, PlaywrightTimeoutError):
            if attempt == 2:
                raise
        page.wait_for_timeout(150)

    assert box is not None and box["width"] > 0 and box["height"] > 0, (
        "WorldMap SVG bounding box not available"
    )
    page.mouse.click(box["x"] + box["width"] * 0.52, box["y"] + box["height"] * 0.48)


def solve_duel_round(page: Page) -> str:
    """Solve the current DuelArena round via rendered DOM and advance. Returns detected format."""
    container = _get_duel_container(page)
    container.wait_for(state="visible", timeout=20000)
    container.locator("h2").first.wait_for(state="visible", timeout=10000)

    # Wait until an active (unlocked) round control is visible inside the duel container
    wait_for_any_locator(
        page,
        [
            container.get_by_role("button", name=re.compile(r"Lock In Pin", re.I)),
            container.get_by_role("button", name=re.compile(r"Lock In Guess", re.I)),
            container.locator(".grid button:not([disabled])"),
        ],
        timeout_ms=20000,
    )

    fmt = _detect_round_format(page, scope=container)

    if fmt in ("trivia", "logic"):
        btn = container.locator(".grid button:not([disabled])").first
        btn.wait_for(state="visible", timeout=5000)
        btn.click()
    elif fmt == "geopin":
        svg = container.locator('svg[viewBox="0 0 900 460"]').first
        _click_map_center(page, svg)
        lock_btn = container.get_by_role("button", name=re.compile(r"Lock In Pin", re.I))
        lock_btn.wait_for(state="visible", timeout=5000)
        if lock_btn.is_disabled():
            # Retry slightly offset click in case center hit an edge
            svg.wait_for(state="visible", timeout=5000)
            box = svg.bounding_box()
            assert box is not None
            page.mouse.click(box["x"] + box["width"] * 0.55, box["y"] + box["height"] * 0.45)
        lock_btn.click()
    elif fmt == "guess":
        slider = container.locator('input[type="range"]').first
        slider.wait_for(state="visible", timeout=5000)
        min_v = float(slider.get_attribute("min") or "0")
        max_v = float(slider.get_attribute("max") or "100")
        mid_v = str(int((min_v + max_v) / 2))
        slider.fill(mid_v)
        lock_btn = container.get_by_role("button", name=re.compile(r"Lock In Guess", re.I))
        lock_btn.click()

    # Wait for Next Round or See Results button and click it
    next_btn = container.get_by_role("button", name=re.compile(r"^(Next Round|See Results)$", re.I))
    next_btn.wait_for(state="visible", timeout=10000)
    next_btn.click()
    return fmt


def complete_duel_match(page: Page, max_rounds: int = 5) -> list[str]:
    """Complete a full DuelArena match and wait for Summary phase."""
    formats_seen: list[str] = []
    for round_num in range(1, max_rounds + 1):
        # If summary already reached, stop
        if page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I)).count() > 0:
            break

        # Wait for the expected round counter (e.g., "1 / 5", "2 / 5") to settle
        wait_for_any_locator(
            page,
            [
                page.locator("div.atlas-card").filter(
                    has_text=re.compile(rf"{round_num}\s*/\s*{max_rounds}")
                ),
                page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I)),
            ],
            timeout_ms=20000,
        )
        if page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I)).count() > 0:
            break

        fmt = solve_duel_round(page)
        formats_seen.append(fmt)

        if round_num < max_rounds:
            # Wait for either the next round counter or summary screen before next iteration
            wait_for_any_locator(
                page,
                [
                    page.locator("div.atlas-card").filter(
                        has_text=re.compile(rf"{round_num + 1}\s*/\s*{max_rounds}")
                    ),
                    page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I)),
                ],
                timeout_ms=10000,
            )

    # Wait for Summary screen
    wait_for_any_locator(
        page,
        [
            page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I)),
            page.get_by_role("button", name=re.compile(r"Play Again|Rematch|Back to Arena", re.I)),
        ],
        timeout_ms=15000,
    )
    return formats_seen


def solve_daily_challenge(
    page: Page,
    on_after_answer: Callable[[Page, int, str], None] | None = None,
) -> list[str]:
    """Complete all 5 challenges on /daily via rendered DOM."""
    formats_seen: list[str] = []

    for idx in range(5):
        # If already on completion grid, stop
        if page.locator("text=/\\/\\s*5/").count() > 0 and (
            page.get_by_role("button", name=re.compile(r"Share Daily Grid", re.I)).count() > 0
        ):
            break

        wait_for_any_locator(
            page,
            [
                page.locator('svg[viewBox="0 0 900 460"]'),
                page.locator('input[type="range"]'),
                page.locator(".grid button"),
            ],
            timeout_ms=15000,
        )
        fmt = _detect_round_format(page)
        formats_seen.append(fmt)

        if fmt in ("trivia", "logic"):
            page.locator(".grid button").first.click()
        elif fmt == "geopin":
            _click_map_center(page)
            lock_btn = page.get_by_role("button", name=re.compile(r"Lock In Pin", re.I))
            lock_btn.wait_for(state="visible", timeout=5000)
            lock_btn.click()
        elif fmt == "guess":
            slider = page.locator('input[type="range"]').first
            min_v = float(slider.get_attribute("min") or "0")
            max_v = float(slider.get_attribute("max") or "100")
            slider.fill(str(int((min_v + max_v) / 2)))
            lock_btn = page.get_by_role("button", name=re.compile(r"Lock In Estimate", re.I))
            lock_btn.click()

        next_btn = page.get_by_role("button", name=re.compile(r"^(Next|View Grid)", re.I))
        next_btn.wait_for(state="visible", timeout=10000)

        if on_after_answer is not None:
            on_after_answer(page, idx, fmt)

        next_btn.click()
        page.wait_for_timeout(150)

    # Wait for completion grid
    page.get_by_role("button", name=re.compile(r"Share Daily Grid", re.I)).wait_for(
        state="visible", timeout=15000
    )
    return formats_seen
