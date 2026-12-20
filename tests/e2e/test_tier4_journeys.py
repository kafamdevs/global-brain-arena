"""Tier 4 — Real-World End-to-End Player Journey tests (opaque-box)."""

from __future__ import annotations

import re
from playwright.sync_api import Page, expect

from helpers import (
    ErrorCollector,
    complete_duel_match,
    navigate,
    solve_daily_challenge,
    wait_for_any_locator,
)


def test_full_player_journey_country_daily_duel_profile_party(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    # 1. New player lands on / and picks a country in Navbar (Germany)
    navigate(page, base_url, "/")
    switch_btn = page.locator('button[title="Switch your country"]').first
    switch_btn.wait_for(state="visible", timeout=15000)
    switch_btn.click()
    page.locator("header button", has_text=re.compile(r"Germany", re.I)).first.click()
    expect(switch_btn).to_contain_text(re.compile(r"DE|🇩🇪"), timeout=15000)

    # 2. Completes /daily
    navigate(page, base_url, "/daily")
    daily_formats = solve_daily_challenge(page)
    assert len(daily_formats) == 5, f"Expected 5 daily rounds, got {len(daily_formats)}"

    # 3. Plays a category 1v1 duel on / (History)
    navigate(page, base_url, "/")
    page.get_by_role("button", name=re.compile(r"History", re.I)).first.click()
    page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I)).click()
    duel_formats = complete_duel_match(page, max_rounds=5)
    assert len(duel_formats) == 5, f"Expected 5 duel rounds, got {len(duel_formats)}"

    # Open ShareCardModal from Duel Summary and close it reliably
    share_btn = page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I))
    share_btn.wait_for(state="visible")
    share_btn.click()

    modal = page.locator("div.fixed").filter(has_text="Passport Stamp Card").first
    expect(modal).to_be_visible()
    close_btn = modal.locator('button[aria-label="Close"]').first
    if close_btn.count() == 0:
        close_btn = modal.locator("button").first
    expect(close_btn).to_be_visible()
    close_btn.click()
    expect(modal).to_be_hidden()

    # 4. Checks /profile Passport
    navigate(page, base_url, "/profile")
    profile_main = page.locator("main").first
    expect(profile_main).to_contain_text("Germany", timeout=15000)
    expect(profile_main).not_to_contain_text("No duels played yet", timeout=15000)
    page.locator('svg[viewBox="0 0 240 240"]').first.wait_for(state="visible", timeout=15000)

    # 5. Visits /party and launches a party match
    navigate(page, base_url, "/party")
    expect(page.locator("text=/Room\\s+/i").first).to_be_visible()
    expect(page.locator("text=/ARENA-[A-Z0-9]+/i").first).to_be_visible()
    copy_invite = page.get_by_role("button", name=re.compile(r"Copy Invite Link", re.I))
    expect(copy_invite).to_be_visible()
    start_party = page.get_by_role("button", name=re.compile(r"Start Party Match", re.I))
    expect(start_party).to_be_visible()
    start_party.click()

    wait_for_any_locator(
        page,
        [
            page.locator('svg[viewBox="0 0 900 460"]'),
            page.locator('input[type="range"]'),
            page.locator(".grid button"),
        ],
        timeout_ms=20000,
    )

    errors.assert_clean("test_full_player_journey_country_daily_duel_profile_party")
