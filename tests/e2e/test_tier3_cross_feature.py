"""Tier 3 — Cross-Feature Combinations E2E tests (opaque-box)."""

from __future__ import annotations

import re
from playwright.sync_api import Page, expect

from helpers import (
    ErrorCollector,
    complete_duel_match,
    navigate,
    solve_daily_challenge,
)


def _extract_first_int(text: str) -> int:
    m = re.search(r"\d+", text.replace(",", ""))
    return int(m.group(0)) if m else 0


def test_daily_updates_profile_stats_and_radar(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    # Check baseline /profile before /daily
    navigate(page, base_url, "/profile")
    profile_main = page.locator("main").first
    expect(profile_main).to_contain_text(
        re.compile(r"Recent Duels \(0\)|1500"), timeout=15000
    )

    # Complete /daily
    navigate(page, base_url, "/daily")
    solve_daily_challenge(page)

    # Navigate to /profile and verify daily completion is reflected
    navigate(page, base_url, "/profile")
    profile_main_after = page.locator("main").first
    expect(profile_main_after).not_to_contain_text("1500", timeout=15000)
    expect(profile_main_after).to_contain_text("Daily Challenger", timeout=15000)

    # RadarChart SVG should still render cleanly with 6 axes
    radar = page.locator('svg[viewBox="0 0 240 240"]').first
    radar.wait_for(state="visible")
    radar_text = radar.text_content() or ""
    assert "Trivia" in radar_text and "Geo-Pin" in radar_text, (
        f"RadarChart should contain Trivia and Geo-Pin axes, got {radar_text!r}"
    )

    errors.assert_clean("test_daily_updates_profile_stats_and_radar")


def test_duel_updates_profile_and_world_standings(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    # Capture initial /profile Recent Duels state
    navigate(page, base_url, "/profile")
    expect(page.locator("main").first).to_contain_text(
        "Recent Duels (0)", timeout=15000
    )

    # Capture initial myCountry games count in World Country Standings on /
    navigate(page, base_url, "/")
    you_row = page.locator("table tbody tr", has_text="YOU").first
    you_row.wait_for(state="visible", timeout=15000)
    before_games_cell = you_row.locator("td").nth(2)
    expect(before_games_cell).to_contain_text(re.compile(r"\d+"), timeout=15000)
    before_games_text = before_games_cell.inner_text().strip()
    before_games = _extract_first_int(before_games_text)
    assert before_games > 0, f"Expected positive initial games count, got {before_games}"

    play_btn = page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I))
    play_btn.click()
    complete_duel_match(page, max_rounds=5)

    # Check /profile Recent Duels updated to (1) with a duel entry
    navigate(page, base_url, "/profile")
    profile_main = page.locator("main").first
    expect(profile_main).to_contain_text("Recent Duels (1)", timeout=15000)
    expect(profile_main).not_to_contain_text("No duels played yet", timeout=15000)
    expect(profile_main).to_contain_text(
        re.compile(r"(WIN|LOSS|DRAW|vs\s+)", re.I), timeout=15000
    )

    # Check / World Country Standings incremented myCountry games count
    navigate(page, base_url, "/")
    you_row_after = page.locator("table tbody tr", has_text="YOU").first
    you_row_after.wait_for(state="visible", timeout=15000)
    after_games_cell = you_row_after.locator("td").nth(2)
    expect(after_games_cell).not_to_have_text(before_games_text, timeout=15000)
    after_games = _extract_first_int(after_games_cell.inner_text())
    assert after_games > before_games, (
        f"Expected myCountry games count to increment after duel (before={before_games}, after={after_games})"
    )

    errors.assert_clean("test_duel_updates_profile_and_world_standings")


def test_navbar_country_switch_propagates_to_home_and_profile(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")

    switch_btn = page.locator('button[title="Switch your country"]').first
    switch_btn.wait_for(state="visible", timeout=15000)
    switch_btn.click()

    # Select Japan (🇯🇵) from the country picker
    japan_btn = page.locator("header button", has_text=re.compile(r"Japan", re.I)).first
    japan_btn.wait_for(state="visible", timeout=15000)
    japan_btn.click()

    # Verify Navbar & Homepage "Play a Stranger" flag & YOU badge reflect Japan (JP / 🇯🇵)
    expect(switch_btn).to_contain_text(re.compile(r"JP|🇯🇵"), timeout=15000)
    play_stranger = page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I))
    expect(play_stranger).to_contain_text("🇯🇵", timeout=15000)
    expect(
        page.locator("tr", has_text=re.compile(r"Japan", re.I)).locator("text=YOU").first
    ).to_be_visible(timeout=15000)

    # Verify /profile reflects Japan
    navigate(page, base_url, "/profile")
    expect(page.locator("main").first).to_contain_text(
        re.compile(r"Japan|🇯🇵"), timeout=15000
    )

    errors.assert_clean("test_navbar_country_switch_propagates_to_home_and_profile")
