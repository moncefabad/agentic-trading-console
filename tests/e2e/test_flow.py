"""Added by Moncef Abad, 2026: end-to-end tests of the redesigned UI in a real browser.

The app runs as the one-process demo (DEMO_MODE=1), so these tests need no
separate agent processes. Locally set E2E_BROWSER_CHANNEL=chrome to use an
installed Chrome; CI installs Playwright's Chromium.
"""

import os
import socket
import subprocess
import sys
import time
from collections.abc import Iterator

import httpx
import pytest

pytestmark = pytest.mark.e2e
sync_api = pytest.importorskip("playwright.sync_api")


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def base_url() -> Iterator[str]:
    port = _free_port()
    env = {**os.environ, "DEMO_MODE": "1", "DEMO_RUNS_PER_MINUTE": "1000", "DEMO_RUNS_PER_HOUR": "10000"}
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "simulator.main:app", "--host", "127.0.0.1", "--port", str(port)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    for _ in range(100):
        try:
            if httpx.get(url + "/api/config", timeout=1).status_code == 200:
                break
        except httpx.HTTPError:
            time.sleep(0.2)
    yield url
    proc.terminate()
    proc.wait(timeout=10)


@pytest.fixture(scope="module")
def browser() -> Iterator[object]:
    with sync_api.sync_playwright() as p:
        channel = os.environ.get("E2E_BROWSER_CHANNEL") or None
        try:
            b = p.chromium.launch(channel=channel)
        except Exception as e:  # browser not installed
            pytest.skip(f"No browser for e2e: {e}")
        yield b
        b.close()


@pytest.fixture
def page(browser, base_url):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()
    errors: list[str] = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(base_url + "/")
    yield pg
    ctx.close()
    assert errors == [], errors


def run_and_wait(page, days: int, seed: int) -> None:
    page.fill("#sim_days", str(days))
    page.fill("#sim_seed", str(seed))
    page.click("#run-btn")
    page.wait_for_function("() => window.__sim && window.__sim.summary", timeout=90_000)


def test_prototype_flow(page) -> None:
    """Setup → warning → fix → run → results → click ✕ → see the rule → back → Rejected only."""
    expect = sync_api.expect
    expect(page.locator("#prerun")).to_contain_text("Most BUYs will be rejected")
    expect(page.locator("#prerun")).to_contain_text("66 × $151.50 = $9,999")
    page.get_by_role("button", name="Set quantity to 66").click()
    expect(page.locator("#prerun")).to_contain_text("Quantity set to 66")
    expect(page.locator("#alphabot_trade_qty")).to_have_value("66")
    page.fill("#sim_days", "500")
    page.fill("#sim_seed", "2")
    page.click("#run-btn")
    expect(page.locator("#status")).to_contain_text("Running · day", timeout=15_000)
    page.wait_for_function("() => window.__sim && window.__sim.summary", timeout=90_000)
    expect(page.locator("#status")).to_contain_text("Completed · 500 days")
    expect(page.locator("#price-plot .main-svg").first).to_be_visible()
    # Click the ✕ marker for day 281 on the chart.
    page.wait_for_selector("#price-plot .scatterlayer .trace path.point")
    page.locator("#price-plot").scroll_into_view_if_needed()
    page.evaluate("document.getElementById('price-plot').scrollIntoView({block: 'center'})")
    clicked = page.evaluate(
        """() => {
          const gd = document.getElementById('price-plot');
          const ti = gd.data.findIndex(t => t.name === 'Rejected');
          const pi = gd.data[ti].x.indexOf(281);
          const xa = gd._fullLayout.xaxis, ya = gd._fullLayout.yaxis;
          const box = gd.querySelector('.nsewdrag').getBoundingClientRect();
          return { x: box.left + xa.l2p(gd.data[ti].x[pi]), y: box.top + ya.l2p(gd.data[ti].y[pi]) };
        }"""
    )
    page.mouse.move(clicked["x"] - 20, clicked["y"])
    page.mouse.move(clicked["x"], clicked["y"], steps=5)
    page.wait_for_timeout(200)
    page.mouse.click(clicked["x"], clicked["y"])
    title = page.locator("#detail-title")
    expect(title).to_contain_text("Day 281 · BUY 66 TECH (synthetic) @ $151.99")
    expect(title).to_be_focused()
    rule = page.locator('.rule[data-result="fail"]')
    expect(rule).to_contain_text("Max trade size")
    expect(rule).to_contain_text("limit $10,000")
    expect(rule).to_contain_text("actual $10,032")
    expect(rule).to_contain_text("Over by $32")
    page.click("#detail-back")
    expect(page.locator("#timeline")).to_be_visible()
    page.get_by_role("button", name="Rejected, 1 day").click()
    rows = page.locator("#timeline .row")
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("Rejected · Max trade size")


def test_keyboard_paths(page) -> None:
    """Run from the keyboard, arrow through the timeline, Enter opens, Esc returns."""
    expect = sync_api.expect
    page.fill("#sim_days", "300")
    page.fill("#sim_seed", "1234")
    page.focus("#run-btn")
    page.keyboard.press("Enter")
    page.wait_for_function("() => window.__sim && window.__sim.summary", timeout=90_000)
    page.locator("#timeline [tabindex='0']").focus()
    first = page.evaluate("document.activeElement.dataset.key")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("ArrowDown")
    key = page.evaluate("document.activeElement.dataset.key")
    assert key != first
    outline = page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    assert outline != "none", "focus must be visible"
    while not key.startswith("d"):
        page.keyboard.press("ArrowDown")
        key = page.evaluate("document.activeElement.dataset.key")
    page.keyboard.press("Enter")
    expect(page.locator("#detail-title")).to_be_focused()
    page.keyboard.press("Escape")
    assert page.evaluate("document.activeElement.dataset.key") == key


def test_outage_is_never_a_rejection(page) -> None:
    """Simulated RiskGuard outage: 'Completed with errors', no rejections, 9 problem days."""
    expect = sync_api.expect
    page.click("details.advanced summary")
    page.fill("#simulate_riskguard_outage_from_day", "88")
    run_and_wait(page, 500, 1234)
    expect(page.locator("#status")).to_contain_text("Completed with errors · 9 days had no risk review")
    expect(page.locator("#status")).not_to_contain_text("127.0.0.1")
    expect(page.get_by_role("button", name="Rejected, 0 days")).to_have_attribute("aria-disabled", "true")
    page.get_by_role("button", name="Problems, 9 days").click()
    rows = page.locator("#timeline .row")
    expect(rows).to_have_count(9)
    for i in range(9):
        expect(rows.nth(i)).to_contain_text("RiskGuard unavailable · no risk review")
    expect(page.locator(".note")).to_contain_text("These markers are not rejections")


def test_cancel_keeps_results_so_far(page) -> None:
    expect = sync_api.expect
    page.fill("#sim_days", "500")
    page.fill("#sim_seed", "1234")
    page.click("#run-btn")
    expect(page.locator("#status")).to_contain_text("Running · day", timeout=15_000)
    page.click("#cancel-btn")
    expect(page.locator("#status")).to_contain_text("Cancelled at day")
    assert page.evaluate("window.__sim.records.length") > 0


def test_validation_is_field_level(page) -> None:
    expect = sync_api.expect
    page.fill("#alphabot_trade_qty", "0")
    page.fill("#alphabot_short_sma", "40")
    expect(page.locator("#help-alphabot_trade_qty")).to_contain_text("Trade quantity must be a whole number of 1 or more.")
    expect(page.locator("#help-alphabot_short_sma")).to_contain_text("now 40 vs 30")
    expect(page.locator("#run-btn")).to_be_disabled()
    expect(page.locator("#run-btn")).to_have_text("Fix 1 setting to run")


def test_narrow_layout_and_theme(browser, base_url) -> None:
    expect = sync_api.expect
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    pg = ctx.new_page()
    pg.goto(base_url + "/")
    assert pg.evaluate("document.documentElement.scrollWidth") <= 390
    pg.get_by_role("button", name="Menu").click()
    pg.get_by_role("radio", name="Dark").click()
    assert pg.evaluate("document.documentElement.dataset.theme") == "dark"
    pg.reload()
    assert pg.evaluate("document.documentElement.dataset.theme") == "dark"
    run_and_wait(pg, 120, 1234)
    nav = pg.locator("#bottom-nav")
    expect(nav).to_be_visible()
    expect(nav.get_by_role("button", name="Decisions")).to_contain_text("120")
    assert pg.evaluate("document.documentElement.scrollWidth") <= 390
    # Overview first: outcome and agents are visible, the chart is not.
    expect(pg.locator("#outcome-body")).to_be_visible()
    expect(pg.locator("#agents")).to_be_visible()
    expect(pg.locator("#chart-area")).not_to_be_visible()
    # Every control the bottom bar and overview offer is at least 44 px tall.
    heights = pg.evaluate(
        "[...document.querySelectorAll('#bottom-nav button, #outcome button, #agents button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height)"
    )
    assert heights and min(heights) >= 44, heights
    nav.get_by_role("button", name="Chart").click()
    expect(pg.locator("#chart-area")).to_be_visible()
    assert pg.evaluate("document.querySelector('#price-plot').getBoundingClientRect().width") <= 390
    ctx.close()


def test_mobile_decision_is_a_full_screen_sheet(browser, base_url) -> None:
    expect = sync_api.expect
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    pg = ctx.new_page()
    pg.goto(base_url + "/")
    run_and_wait(pg, 500, 1234)
    pg.locator("#bottom-nav").get_by_role("button", name="Decisions").click()
    pg.get_by_role("button", name="Rejected, 7 days").click()
    pg.locator("#timeline .row").first.click()
    box = pg.evaluate("(() => { const r = document.querySelector('#side').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    assert box == [0, 0, 390, 844], box
    expect(pg.locator(".rule[data-result='fail']")).to_be_visible()
    # Technical details start collapsed and open on demand.
    assert pg.evaluate("document.querySelector('#tech').open") is False
    pg.locator("#tech summary").click()
    expect(pg.locator("#tech pre.json").first).to_be_visible()
    pg.get_by_role("button", name="Show on chart").click()
    expect(pg.locator("#chart-area")).to_be_visible()
    ctx.close()


def test_agent_flow_counts_and_filters(page) -> None:
    """The agents view shows what each agent did and links to the matching decisions."""
    expect = sync_api.expect
    run_and_wait(page, 500, 1234)
    flow = page.locator("#agents")
    expect(flow.locator('[data-agent="alphabot"] .agent-big')).to_contain_text("22")
    expect(flow.locator('[data-agent="riskguard"] .agent-big')).to_contain_text("7")
    expect(flow.locator('[data-agent="simulator"] .agent-big')).to_contain_text("9")
    expect(flow).to_contain_text("Max trade size")
    expect(page.locator("#outcome-body .hero-value")).to_have_text("$98,817")
    flow.locator('[data-agent="riskguard"]').click()
    expect(page.locator("#timeline .row")).to_have_count(7)


def test_finding_links_to_its_day(page) -> None:
    """The finding banner's "Show day 124" selects that row and moves focus to it."""
    expect = sync_api.expect
    run_and_wait(page, 500, 1234)
    page.get_by_role("button", name="Show day 124").click()
    row = page.locator("#row-d124")
    expect(row).to_be_focused()
    expect(row).to_be_in_viewport()
    assert page.evaluate("window.__sim.selected") == 124


def test_axis_ticks_are_explicit(page) -> None:
    run_and_wait(page, 500, 1234)
    page.wait_for_selector("#price-plot .xtick text")
    xt = page.evaluate("[...document.querySelectorAll('#price-plot .xtick text')].map(t => t.textContent)")
    yt = page.evaluate("[...document.querySelectorAll('#price-plot .ytick text')].map(t => t.textContent)")
    assert xt == ["Day 1", "Day 100", "Day 200", "Day 300", "Day 400", "Day 500"]
    assert yt == ["$80", "$90", "$100", "$110", "$120", "$130", "$140"]


def test_brand_assets_are_served_and_linked(page, base_url) -> None:
    """Logo mark in the topbar, favicons, touch icon and share image all resolve."""
    expect = sync_api.expect
    expect(page.locator(".topbar .brand-full")).to_be_visible()
    expect(page.get_by_role("img", name="Agentic Trading Simulator")).to_be_visible()
    hrefs = page.evaluate("[...document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon], meta[property=\"og:image\"]')].map(e => e.href || e.content)")
    assert len(hrefs) == 4, hrefs
    for path in ("favicon.svg", "favicon-32.png", "apple-touch-icon.png", "og-image.png", "logo-dark.svg", "logo-white.svg", "logo-full-dark.svg", "logo-full-white.svg"):
        assert httpx.get(f"{base_url}/static/img/{path}").status_code == 200, path
