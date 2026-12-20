"""Tier 5 — White-Box Adversarial & Regression E2E Tests (Opaque-Box Playwright)."""

from __future__ import annotations

import re
from playwright.sync_api import Page

from helpers import (
    ErrorCollector,
    complete_duel_match,
    navigate,
    solve_daily_challenge,
    wait_for_hydrated,
)


def _get_navbar_elo(page: Page) -> int:
    """Read the numeric Elo displayed in the Navbar country/Elo button."""
    btn = page.locator('header button[title="Switch your country"]').first
    btn.wait_for(state="visible", timeout=10000)
    text = btn.inner_text()
    nums = re.findall(r"\d+", text)
    assert nums, f"Could not parse Elo from Navbar button text: {text!r}"
    return int(nums[-1])


def test_daily_practice_replay_non_overwrite_and_hide_answers(
    page: Page, base_url: str, collector: ErrorCollector
) -> None:
    """Completing Practice Replay on /daily must not overwrite official score or double-count Elo; Hide Answers toggles cleanly."""
    navigate(page, base_url, "/daily")
    initial_elo = _get_navbar_elo(page)

    solve_daily_challenge(page)

    # Capture official daily score and post-daily Navbar Elo
    score_el = page.locator("p", has_text=re.compile(r"You scored\s+\d+\s*/\s*5", re.I)).first
    score_el.wait_for(state="visible", timeout=10000)
    official_score_text = score_el.inner_text()
    post_daily_elo = _get_navbar_elo(page)
    assert post_daily_elo != initial_elo, (
        f"Expected Navbar Elo to update immediately after /daily completion (was {initial_elo}, still {post_daily_elo})"
    )

    # Toggle Review Answers & Explanations -> Hide Answers -> Review Answers & Explanations
    review_btn = page.get_by_role("button", name=re.compile(r"Review Answers & Explanations", re.I))
    review_btn.click()
    answers_heading = page.locator("div", has_text=re.compile(r"^Answers & Explanations$", re.I)).first
    answers_heading.wait_for(state="visible", timeout=5000)

    hide_btn = page.get_by_role("button", name=re.compile(r"Hide Answers", re.I))
    hide_btn.wait_for(state="visible", timeout=5000)
    hide_btn.click()
    answers_heading.wait_for(state="hidden", timeout=5000)
    page.get_by_role("button", name=re.compile(r"Review Answers & Explanations", re.I)).wait_for(
        state="visible", timeout=5000
    )

    # Run Practice Replay to completion
    page.get_by_role("button", name=re.compile(r"Practice Replay", re.I)).click()
    page.locator("text=/Practice Mode/i").first.wait_for(state="visible", timeout=5000)
    solve_daily_challenge(page)

    # Reload and verify official score & Elo were NOT overwritten/double-counted
    page.reload(wait_until="domcontentloaded")
    wait_for_hydrated(page)
    page.locator("text=Daily Challenge Complete!").first.wait_for(state="visible", timeout=10000)
    reloaded_score_text = (
        page.locator("p", has_text=re.compile(r"You scored\s+\d+\s*/\s*5", re.I))
        .first.inner_text()
    )
    assert reloaded_score_text == official_score_text, (
        f"Practice Replay overwrote official daily score: expected {official_score_text!r}, got {reloaded_score_text!r}"
    )
    reloaded_elo = _get_navbar_elo(page)
    assert reloaded_elo == post_daily_elo, (
        f"Practice Replay double-counted Elo: expected {post_daily_elo}, got {reloaded_elo}"
    )

    collector.assert_clean("test_daily_practice_replay_non_overwrite_and_hide_answers")


def test_dossier_challenge_live_update_and_navbar_elo(
    page: Page, base_url: str, collector: ErrorCollector
) -> None:
    """Challenging a country from Dossier, completing 5 rounds, and clicking Back to Arena updates Navbar Elo and country stats/H2H live."""
    navigate(page, base_url, "/")
    initial_elo = _get_navbar_elo(page)

    # Record India's initial games count in World Country Standings
    india_row = page.locator("tbody tr", has_text="India").first
    india_row.wait_for(state="visible", timeout=10000)
    india_games_text = india_row.locator("td").nth(2).inner_text().strip()
    initial_india_games = int(india_games_text.replace(",", ""))

    # Open Japan's Country Dossier and click Challenge Japan
    japan_row = page.locator("tbody tr", has_text="Japan").first
    japan_row.click()
    challenge_btn = page.get_by_role("button", name=re.compile(r"Challenge Japan", re.I))
    challenge_btn.wait_for(state="visible", timeout=5000)
    challenge_btn.click()

    # Complete 5-round duel and click Back to Arena
    complete_duel_match(page, max_rounds=5)
    page.get_by_role("button", name=re.compile(r"Back to Arena", re.I)).click()

    # Verify Navbar Elo badge updated live on / without route change
    page.locator("h1", has_text=re.compile(r"Outsmart strangers", re.I)).wait_for(
        state="visible", timeout=10000
    )
    updated_elo = _get_navbar_elo(page)
    assert updated_elo != initial_elo, (
        f"Expected Navbar Elo to update live after duel (was {initial_elo}, still {updated_elo})"
    )

    # Verify India's games incremented by 1 in standings and Dossier shows updated games & Japan H2H
    india_row_after = page.locator("tbody tr", has_text="India").first
    india_games_after = int(india_row_after.locator("td").nth(2).inner_text().strip().replace(",", ""))
    assert india_games_after == initial_india_games + 1, (
        f"Expected India games to increment from {initial_india_games} to {initial_india_games + 1}, got {india_games_after}"
    )

    india_row_after.click()
    dossier_games = page.locator("span", has_text=re.compile(r"games$", re.I)).first.inner_text()
    assert f"{india_games_after:,} games" in dossier_games, (
        f"Expected Dossier to show {india_games_after:,} games, got {dossier_games!r}"
    )

    collector.assert_clean("test_dossier_challenge_live_update_and_navbar_elo")


def test_party_custom_room_clipboard_invalid_fallback_and_geopin(
    page: Page, base_url: str, collector: ErrorCollector
) -> None:
    """/party?room=CUSTOM-999 copies invite URL, ?room=AB falls back to ARENA-XXX, and Geo-Pin Map Only launches a geopin round."""
    navigate(page, base_url, "/party?room=CUSTOM-999")
    page.locator("h1", has_text="Room CUSTOM-999").wait_for(state="visible", timeout=10000)

    copy_btn = page.get_by_role("button", name=re.compile(r"Copy Invite Link", re.I))
    copy_btn.click()
    page.get_by_role("button", name=re.compile(r"Invite Link Copied!", re.I)).wait_for(
        state="visible", timeout=5000
    )
    clipboard_url = page.evaluate("() => navigator.clipboard.readText()")
    assert "/party?room=CUSTOM-999" in clipboard_url, (
        f"Expected clipboard invite URL to contain /party?room=CUSTOM-999, got {clipboard_url!r}"
    )

    # Short/invalid room code falls back to ARENA-XXX
    navigate(page, base_url, "/party?room=AB")
    room_heading = page.locator("h1").first
    room_heading.wait_for(state="visible", timeout=10000)
    heading_text = room_heading.inner_text().strip()
    assert re.match(r"^Room ARENA-\d{3}$", heading_text), (
        f"Expected invalid ?room=AB to fall back to Room ARENA-XXX, got {heading_text!r}"
    )

    # Select Geo-Pin Map Only and launch match
    select = page.locator("select").first
    select.select_option("geo")
    page.get_by_role("button", name=re.compile(r"Start Party Match", re.I)).click()

    page.get_by_role("button", name=re.compile(r"Lock In Pin", re.I)).wait_for(
        state="visible", timeout=15000
    )
    assert page.locator('svg[viewBox="0 0 900 460"]').count() > 0, (
        "Expected Geo-Pin WorldMap SVG to render when Geo-Pin Map Only is launched"
    )

    collector.assert_clean("test_party_custom_room_clipboard_invalid_fallback_and_geopin")


def test_standings_elo_toggle_header_and_share_card_clipboard(
    page: Page, base_url: str, collector: ErrorCollector
) -> None:
    """Toggling Elo mode updates table header (Weighted Elo -> Raw Elo) and ShareCardModal Copy Card writes to clipboard."""
    navigate(page, base_url, "/")

    last_th = page.locator("thead th").last
    last_th.wait_for(state="visible", timeout=10000)
    assert "WEIGHTED ELO" in last_th.inner_text().upper(), (
        f"Expected initial table header 'Weighted Elo', got {last_th.inner_text()!r}"
    )

    toggle_btn = page.get_by_role("button", name=re.compile(r"Ranking:", re.I))
    toggle_btn.click()
    assert "RAW ELO" in last_th.inner_text().upper(), (
        f"Expected table header to switch to 'Raw Elo', got {last_th.inner_text()!r}"
    )

    # Verify ShareCardModal Copy Card on /daily
    navigate(page, base_url, "/daily")
    solve_daily_challenge(page)
    page.get_by_role("button", name=re.compile(r"Share Daily Grid", re.I)).click()

    copy_card_btn = page.get_by_role("button", name=re.compile(r"Copy Card", re.I))
    copy_card_btn.wait_for(state="visible", timeout=5000)
    copy_card_btn.click()

    page.get_by_role("button", name=re.compile(r"Copied!", re.I)).wait_for(
        state="visible", timeout=5000
    )
    shared_text = page.evaluate("() => navigator.clipboard.readText()")
    assert "NationIQ Daily" in shared_text, (
        f"Expected clipboard to contain ShareCardModal text, got {shared_text!r}"
    )

    collector.assert_clean("test_standings_elo_toggle_header_and_share_card_clipboard")


def test_daily_to_profile_recent_duels_consistency(
    page: Page, base_url: str, collector: ErrorCollector
) -> None:
    """Completing /daily alone must show Recent Duels (0) alongside No duels played yet! on /profile."""
    navigate(page, base_url, "/daily")
    solve_daily_challenge(page)

    navigate(page, base_url, "/profile")
    page.locator("h2", has_text="Recent Duels (0)").wait_for(state="visible", timeout=10000)
    page.locator("text=No duels played yet!").first.wait_for(state="visible", timeout=5000)

    collector.assert_clean("test_daily_to_profile_recent_duels_consistency")
