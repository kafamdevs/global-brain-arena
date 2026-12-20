"""Tier 2 — Boundary & Corner Cases E2E tests (opaque-box)."""

from __future__ import annotations

import re
from playwright.sync_api import Page, expect

from helpers import (
    ErrorCollector,
    navigate,
    solve_daily_challenge,
    solve_duel_round,
    wait_for_any_locator,
    wait_for_hydrated,
)


def test_geopin_out_of_bounds_click_graceful(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")
    page.get_by_role("button", name=re.compile(r"Geo-Pin", re.I)).first.click()
    page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I)).click()

    tested_geopin = False
    for _ in range(5):
        wait_for_any_locator(
            page,
            [
                page.locator('svg[viewBox="0 0 900 460"]'),
                page.locator('input[type="range"]'),
                page.locator(".grid button"),
            ],
            timeout_ms=20000,
        )

        lock_btn = page.get_by_role("button", name=re.compile(r"Lock In Pin", re.I))
        if (
            page.locator('svg[viewBox="0 0 900 460"]').count() > 0
            and lock_btn.count() > 0
        ):
            svg = page.locator('svg[viewBox="0 0 900 460"]').first
            svg.wait_for(state="visible", timeout=10000)
            svg.scroll_into_view_if_needed()
            box = svg.bounding_box()
            assert box is not None

            # Click top-left corner (15, 15) outside Natural Earth projection oval
            page.mouse.click(box["x"] + 15, box["y"] + 15)

            lock_btn.wait_for(state="visible")
            oob_feedback = page.locator("text=/Click inside the world map oval|outside/i").first
            expect(lock_btn).to_be_disabled()
            expect(oob_feedback).to_be_visible()

            # Subsequent valid center click must enable Lock In Pin
            page.mouse.click(
                box["x"] + box["width"] * 0.52, box["y"] + box["height"] * 0.48
            )
            expect(lock_btn).to_be_enabled()
            lock_btn.click()

            next_btn = page.get_by_role(
                "button", name=re.compile(r"^(Next Round|See Results)$", re.I)
            )
            next_btn.wait_for(state="visible", timeout=10000)
            tested_geopin = True
            break

        # Not a geopin round yet (e.g., trivia/geo question); advance to next round
        solve_duel_round(page)
        page.wait_for_timeout(150)

    assert tested_geopin, "Expected at least one geopin round in Geo-Pin category duel"
    errors.assert_clean("test_geopin_out_of_bounds_click_graceful")


def _solve_daily_locking_guess_extreme(page: Page, extreme: str) -> bool:
    """Play through /daily, locking 'min' or 'max' on any guess slider round."""
    saw_guess = False
    for _ in range(5):
        wait_for_any_locator(
            page,
            [
                page.locator('svg[viewBox="0 0 900 460"]'),
                page.locator('input[type="range"]'),
                page.locator(".grid button"),
            ],
            timeout_ms=15000,
        )
        if page.locator('input[type="range"]').count() > 0:
            saw_guess = True
            slider = page.locator('input[type="range"]').first
            val = slider.get_attribute(extreme) or ("0" if extreme == "min" else "100")
            slider.fill(val)
            assert slider.input_value() == str(int(float(val))) or slider.input_value() == val

            page.get_by_role("button", name=re.compile(r"Lock In Estimate", re.I)).click()
            nxt = page.get_by_role("button", name=re.compile(r"^(Next|View Grid)", re.I)).first
            nxt.wait_for(state="visible", timeout=10000)
            banner_text = nxt.locator("xpath=..").inner_text().strip()
            assert len(banner_text) > 10, (
                f"Feedback should render cleanly after locking {extreme} guess extreme"
            )
            nxt.click()
        elif page.locator(".grid button").count() > 0:
            page.locator(".grid button").first.click()
            page.get_by_role("button", name=re.compile(r"^(Next|View Grid)", re.I)).first.click()
        elif page.locator('svg[viewBox="0 0 900 460"]').count() > 0:
            svg = page.locator('svg[viewBox="0 0 900 460"]').first
            box = svg.bounding_box()
            assert box is not None
            page.mouse.click(box["x"] + box["width"] * 0.52, box["y"] + box["height"] * 0.48)
            page.get_by_role("button", name=re.compile(r"Lock In Pin", re.I)).click()
            page.get_by_role("button", name=re.compile(r"^(Next|View Grid)", re.I)).first.click()

        page.wait_for_timeout(150)
    return saw_guess


def test_guess_slider_min_and_max_extremes(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/daily")

    # Lock min extreme on first /daily run
    saw_min = _solve_daily_locking_guess_extreme(page, "min")
    assert saw_min, "Expected at least one 'guess' slider challenge in /daily (min test)"

    # Click Practice Replay and lock max extreme
    replay_btn = page.get_by_role("button", name=re.compile(r"Practice Replay", re.I))
    replay_btn.wait_for(state="visible", timeout=10000)
    replay_btn.click()

    saw_max = _solve_daily_locking_guess_extreme(page, "max")
    assert saw_max, "Expected at least one 'guess' slider challenge in /daily replay (max test)"

    errors.assert_clean("test_guess_slider_min_and_max_extremes")


def test_duel_timeout_auto_lock(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")
    page.get_by_role("button", name=re.compile(r"Play a Stranger", re.I)).click()

    # Wait for Round 1 interactive state
    wait_for_any_locator(
        page,
        [
            page.locator('svg[viewBox="0 0 900 460"]'),
            page.locator('input[type="range"]'),
            page.locator(".grid button"),
        ],
        timeout_ms=20000,
    )

    # Do NOT answer; wait for the round timer to expire and auto-lock
    next_btn = page.get_by_role("button", name=re.compile(r"^(Next Round|See Results)$", re.I))
    next_btn.wait_for(state="visible", timeout=28000)
    assert next_btn.is_visible(), "Round should auto-lock on timeout and reveal Next Round"

    # Assert Time up! or 0s indicator is visible
    timeout_indicator = page.locator("text=/Time up!|\\b0s\\b/i").first
    expect(timeout_indicator).to_be_visible()

    # Verify advancing works after timeout
    next_btn.click()
    errors.assert_clean("test_duel_timeout_auto_lock")


def test_profile_name_empty_whitespace_and_special_chars(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/profile")

    # Empty / whitespace name should retain previous/fallback non-empty name
    page.get_by_role("button", name=re.compile(r"^Edit$", re.I)).click()
    name_input = page.get_by_role("textbox").first
    name_input.wait_for(state="visible")
    name_input.fill("   ")
    page.get_by_role("button", name=re.compile(r"^Save$", re.I)).click()
    page.wait_for_timeout(150)

    heading = page.locator("h1").first
    expect(heading).to_be_visible()
    assert len(heading.inner_text().strip()) > 0, (
        "Saving whitespace-only name should retain a non-empty display name in h1"
    )

    # Special characters name
    page.get_by_role("button", name=re.compile(r"^Edit$", re.I)).click()
    name_input = page.get_by_role("textbox").first
    name_input.wait_for(state="visible")
    special_name = "Dr. Brain-99! ★"
    name_input.fill(special_name)
    page.get_by_role("button", name=re.compile(r"^Save$", re.I)).click()
    expect(heading).to_contain_text(special_name)

    errors.assert_clean("test_profile_name_empty_whitespace_and_special_chars")


def test_zero_match_search_standings_and_dossier(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    navigate(page, base_url, "/")

    # Search World Country Standings with 0 matches
    standings_search = page.locator('input[placeholder*="Search country"]').first
    standings_search.scroll_into_view_if_needed()
    standings_search.fill("ZZZZZZ")
    page.wait_for_timeout(150)
    assert page.locator("tbody tr").count() == 0 or page.locator("text=/No countries|0 match/i").count() > 0, (
        "Standings search for 'ZZZZZZ' should yield 0 rows"
    )
    standings_search.fill("")

    # Open Country Dossier and test H2H filter
    paths = page.locator('svg[viewBox="0 0 900 460"] path')
    h2h_filter = page.locator('input[placeholder*="Filter opponent" i]').first
    for idx in range(0, min(paths.count(), 120), 5):
        p = paths.nth(idx)
        box = p.bounding_box()
        if box and box["width"] > 18 and box["height"] > 18:
            p.click(force=True)
            page.wait_for_timeout(100)
            if h2h_filter.count() > 0 and h2h_filter.is_visible():
                break

    h2h_filter.wait_for(state="visible", timeout=5000)
    h2h_filter.fill("ZZZZZZ")
    page.wait_for_timeout(150)

    # Verify 0 opponent rows / empty-state in H2H list
    h2h_list = h2h_filter.locator("xpath=following-sibling::*").first
    assert h2h_list.locator("> *").count() == 0 or page.locator(
        "text=/No matching|No opponent|No rivalries|0 match/i"
    ).count() > 0, "H2H filter 'ZZZZZZ' should produce 0 opponent rows or empty-state message"

    errors.assert_clean("test_zero_match_search_standings_and_dossier")


def test_url_params_room_and_challenge(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    # ?room=CUSTOM-999 on /party
    navigate(page, base_url, "/party?room=CUSTOM-999")
    expect(page.locator("text=CUSTOM-999").first).to_be_visible()

    # ?challenge=JP on / must launch DuelArena
    navigate(page, base_url, "/?challenge=JP")
    wait_for_any_locator(
        page,
        [
            page.locator("text=/Opening Friend Match|Challenging/i"),
            page.locator("text=/1\\s*\\/\\s*5/"),
            page.locator("text=/Classic Trivia|Logic & Pattern IQ|Geo-Pin Map|Closest Guess/i"),
        ],
        timeout_ms=15000,
    )
    errors.assert_clean("test_url_params_room_and_challenge")


def test_reload_persistence_daily_and_profile(
    page: Page, base_url: str, errors: ErrorCollector
) -> None:
    # Complete /daily and reload
    navigate(page, base_url, "/daily")
    solve_daily_challenge(page)
    page.reload(wait_until="domcontentloaded")
    wait_for_hydrated(page)
    share_grid_btn = page.get_by_role("button", name=re.compile(r"Share Daily Grid", re.I))
    expect(share_grid_btn).to_be_visible()

    # Edit /profile name and reload
    navigate(page, base_url, "/profile")
    page.get_by_role("button", name=re.compile(r"^Edit$", re.I)).click()
    name_input = page.get_by_role("textbox").first
    name_input.wait_for(state="visible")
    name_input.fill("PersistPlayer99")
    page.get_by_role("button", name=re.compile(r"^Save$", re.I)).click()
    expect(page.locator("h1").first).to_contain_text("PersistPlayer99")

    page.reload(wait_until="domcontentloaded")
    wait_for_hydrated(page)
    expect(page.locator("h1").first).to_contain_text("PersistPlayer99")

    errors.assert_clean("test_reload_persistence_daily_and_profile")
