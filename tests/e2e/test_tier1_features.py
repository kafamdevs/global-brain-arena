"""Tier 1 — Core Feature Coverage E2E tests (opaque-box)."""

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


def test_homepage_arena_map_dossier_and_elo_toggle(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")

    # Live Rivalry Ticker visible
    assert page.locator("text=/Live|Rivalry|defeated|vs/i").first.is_visible(), (
        "Live Rivalry Ticker should be visible on homepage"
    )

    # 6 category buttons
    expected_categories = [
        "Mixed Brain Duel",
        "Logic & IQ",
        "Geo-Pin",
        "History",
        "Sports",
        "Math",
    ]
    for cat in expected_categories:
        btn = page.get_by_role("button", name=re.compile(re.escape(cat), re.I))
        assert btn.count() > 0 and btn.first.is_visible(), (
            f"Category button '{cat}' should be visible"
        )

    # WorldMap SVG & clicking a country path to open Country Dossier
    world_map = page.locator('svg[viewBox="0 0 900 460"]').first
    world_map.wait_for(state="visible")
    paths = world_map.locator("path")
    assert paths.count() >= 50, f"Expected world map paths, got {paths.count()}"

    # Click a sizable country path (try several until Country Dossier opens)
    dossier_opened = False
    challenge_btn = page.get_by_role("button", name=re.compile(r"^Challenge\s+.+", re.I))
    for idx in range(0, min(paths.count(), 120), 5):
        p = paths.nth(idx)
        box = p.bounding_box()
        if box and box["width"] > 18 and box["height"] > 18:
            p.click(force=True)
            page.wait_for_timeout(100)
            if challenge_btn.count() > 0 and challenge_btn.first.is_visible():
                dossier_opened = True
                break
    assert dossier_opened, "Clicking a country path on WorldMap should open Country Dossier with Challenge <Country> button"

    # Fair Weighted Elo vs Raw Elo toggle
    toggle_btn = page.get_by_role("button", name=re.compile(r"Ranking:\s*(Fair Weighted Elo|Raw Elo)", re.I))
    toggle_btn.wait_for(state="visible")
    initial_label = toggle_btn.inner_text()
    toggle_btn.click()
    toggled_label = toggle_btn.inner_text()
    assert initial_label != toggled_label, (
        f"Elo toggle label should change after click (was {initial_label!r})"
    )

    # World Country Standings table
    assert page.locator("table").count() > 0 or page.locator("text=/World Country Standings/i").count() > 0, (
        "World Country Standings table should be rendered"
    )
    assert page.locator("tbody tr").count() >= 5, "Standings table should list countries"

    errors.assert_clean("test_homepage_arena_map_dossier_and_elo_toggle")


def test_duel_play_stranger_5_rounds_and_share_card(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")

    play_stranger = page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I))
    play_stranger.click()

    formats = complete_duel_match(page, max_rounds=5)
    assert len(formats) == 5, f"Expected 5 duel rounds, completed {len(formats)}: {formats}"

    # Verify Summary phase and Share Passport Card modal
    share_btn = page.get_by_role("button", name=re.compile(r"Share Passport Card", re.I))
    share_btn.wait_for(state="visible")
    share_btn.click()

    # Modal should appear with copy/share/close controls
    wait_for_any_locator(
        page,
        [
            page.get_by_role("button", name=re.compile(r"Copy|Download|Close", re.I)),
            page.locator("text=/Passport|NationIQ|Elo/i"),
        ],
        timeout_ms=5000,
    )
    errors.assert_clean("test_duel_play_stranger_5_rounds_and_share_card")


def test_duel_category_geopin_and_logic_formats(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    # Verify Geo-Pin category launches geopin format
    navigate(page, base_url, "/")
    page.get_by_role("button", name=re.compile(r"Geo-Pin", re.I)).first.click()
    page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I)).click()
    geo_formats = complete_duel_match(page, max_rounds=5)
    assert "geopin" in geo_formats, f"Geo-Pin category should include geopin rounds, saw {geo_formats}"

    # Verify Logic & IQ category launches logic/trivia format
    navigate(page, base_url, "/")
    page.get_by_role("button", name=re.compile(r"Logic & IQ", re.I)).first.click()
    page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I)).click()
    logic_formats = complete_duel_match(page, max_rounds=5)
    assert any(f in ("logic", "trivia") for f in logic_formats), (
        f"Logic & IQ category should run option-grid rounds, saw {logic_formats}"
    )

    errors.assert_clean("test_duel_category_geopin_and_logic_formats")


def test_play_a_friend_clipboard_and_duel_launch(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")

    play_friend = page.get_by_role("button", name=re.compile(r"Play a Friend", re.I))
    play_friend.click()

    # Should write challenge URL to clipboard and launch DuelArena
    wait_for_any_locator(
        page,
        [
            page.locator('svg[viewBox="0 0 900 460"]'),
            page.locator('input[type="range"]'),
            page.locator(".grid button"),
        ],
        timeout_ms=20000,
    )

    clip_text = page.evaluate("() => navigator.clipboard.readText()")
    assert "http" in clip_text and "challenge=" in clip_text, (
        f"Expected challenge link with 'challenge=' in clipboard, got {clip_text!r}"
    )

    errors.assert_clean("test_play_a_friend_clipboard_and_duel_launch")


def test_daily_challenge_5_steps_explanation_and_share_grid(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/daily")

    explanations_seen = 0

    def check_explanation(p: Page, idx: int, fmt: str) -> None:
        nonlocal explanations_seen
        # Post-answer explanation paragraph rendered alongside "Next" / "View Grid"
        nxt = p.get_by_role("button", name=re.compile(r"^(Next|View Grid)", re.I)).first
        banner = nxt.locator("xpath=..")
        para = banner.locator("p").first
        if para.count() > 0:
            text = para.inner_text()
        else:
            btn_label = nxt.inner_text().strip()
            text = banner.inner_text().replace(btn_label, "")
        assert len(text.strip()) > 10, (
            f"Daily step {idx} should render a non-empty post-answer explanation, got {text!r}"
        )
        explanations_seen += 1

    formats = solve_daily_challenge(page, on_after_answer=check_explanation)
    assert len(formats) == 5, f"Expected 5 daily challenges, solved {len(formats)}"
    assert explanations_seen == 5, f"Expected 5 post-answer explanations, saw {explanations_seen}"

    # Completion grid X / 5
    assert page.locator("text=/[0-5]\\s*\\/\\s*5/").first.is_visible(), (
        "Daily completion score 'X / 5' should be visible"
    )

    # Verify completion screen action buttons
    review_btn = page.get_by_role("button", name=re.compile(r"Review Answers & Explanations", re.I))
    expect(review_btn).to_be_visible()
    replay_btn = page.get_by_role("button", name=re.compile(r"Practice Replay", re.I))
    expect(replay_btn).to_be_visible()

    review_btn.click()
    expect(page.locator("text=/Answers & Explanations/i").first).to_be_visible()
    expect(page.locator("text=/^Answer:/i").first).to_be_visible()

    # Share Daily Grid modal / action
    share_grid_btn = page.get_by_role("button", name=re.compile(r"Share Daily Grid", re.I))
    share_grid_btn.click()

    wait_for_any_locator(
        page,
        [
            page.locator("text=/Copied|Share|NationIQ Daily/i"),
            page.get_by_role("button", name=re.compile(r"Copy|Close", re.I)),
        ],
        timeout_ms=5000,
    )
    errors.assert_clean("test_daily_challenge_5_steps_explanation_and_share_grid")


def test_party_lobby_room_invite_category_and_launch(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/party")

    # Room code ARENA- rendering
    assert page.locator("text=/ARENA-[A-Z0-9]+/i").first.is_visible(), (
        "Party lobby should render an ARENA- room code"
    )

    # Copy Invite Link clipboard feedback
    copy_btn = page.get_by_role("button", name=re.compile(r"Copy Invite Link", re.I))
    copy_btn.click()
    clip_text = page.evaluate("() => navigator.clipboard.readText()")
    assert "room=ARENA-" in clip_text, f"Expected room=ARENA- in clipboard, got {clip_text!r}"

    # Category <select>
    cat_select = page.locator("select").first
    cat_select.wait_for(state="visible")
    options = cat_select.locator("option")
    assert options.count() >= 3, "Party category select should have multiple options"
    second_val = options.nth(1).get_attribute("value")
    if second_val:
        cat_select.select_option(second_val)

    # Start Party Match launches DuelArena
    page.get_by_role("button", name=re.compile(r"Start Party Match", re.I)).click()
    wait_for_any_locator(
        page,
        [
            page.locator('svg[viewBox="0 0 900 460"]'),
            page.locator('input[type="range"]'),
            page.locator(".grid button"),
        ],
        timeout_ms=20000,
    )

    errors.assert_clean("test_party_lobby_room_invite_category_and_launch")


def test_profile_passport_radar_stamps_and_edit_name(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/profile")

    # Edit & Save display name
    page.get_by_role("button", name=re.compile(r"^Edit$", re.I)).click()
    name_input = page.get_by_role("textbox").first
    name_input.wait_for(state="visible")
    name_input.fill("AtlasTester")
    page.get_by_role("button", name=re.compile(r"^Save$", re.I)).click()
    assert page.locator("text=AtlasTester").first.is_visible(), (
        "Updated display name should render after Save"
    )

    # Personal Elo / Win Rate / Best Streak
    for metric in ("Elo", "Win Rate", "Best Streak"):
        assert page.locator(f"text=/{metric}/i").first.is_visible(), (
            f"Profile metric '{metric}' should be visible"
        )

    # 6-axis RadarChart SVG
    radar_svg = page.locator('svg[viewBox="0 0 240 240"]').first
    radar_svg.wait_for(state="visible")
    radar_text = radar_svg.text_content() or ""
    for axis in ("Trivia", "Logic", "Geo-Pin", "History", "Sports", "Math"):
        assert axis in radar_text, f"RadarChart should contain axis '{axis}'"

    # Passport Stamps & Recent Duels sections
    assert page.locator("text=/Passport Stamps|Stamps/i").first.is_visible(), (
        "Passport Stamps section should be visible"
    )
    assert page.locator("text=/Recent Duels|Recent Matches/i").first.is_visible(), (
        "Recent Duels section should be visible"
    )

    errors.assert_clean("test_profile_passport_radar_stamps_and_edit_name")


def test_auth_ui_resilience_no_login_wall(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    for route in ("/", "/daily", "/party", "/profile"):
        navigate(page, base_url, route)
        # Ensure main content renders without a blocking login gate
        assert page.locator("header").first.is_visible(), f"Navbar missing on {route}"
        assert len(page.locator("main, body").first.inner_text().strip()) > 50, (
            f"Route {route} appears empty or blocked"
        )

    # If a Sign-In button is present in Navbar, verify it is visible and enabled
    sign_in = page.locator("header").get_by_role(
        "button", name=re.compile(r"Sign\s*In|Log\s*In|Google", re.I)
    )
    if sign_in.count() > 0:
        assert sign_in.first.is_visible(), "Navbar Sign-In button should be visible"
        assert sign_in.first.is_enabled(), "Navbar Sign-In button should be enabled"

    errors.assert_clean("test_auth_ui_resilience_no_login_wall")
