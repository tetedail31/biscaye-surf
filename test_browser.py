#!/usr/bin/env python3
"""Parcours réel dans Chromium headless (viewport mobile) contre le serveur local."""
import json, subprocess, sys, time, os, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
PORT = 8791
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=ROOT,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
out = {}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"], executable_path="/opt/playwright/chromium-1248/chrome-linux64/chrome")
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="fr-FR",
                            timezone_id="Europe/Paris")
        page = ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
        page.goto(f"http://127.0.0.1:{PORT}/", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__biscaye && window.__biscaye.state.spots.length === 19", timeout=40000)
        page.wait_for_timeout(1200)

        out["cards"] = page.locator("#list .card").count()
        out["markers"] = page.locator(".bub").count()
        out["clusters"] = page.locator(".bub.cl").count()
        out["hero"] = page.locator("#hero").inner_text()[:220]
        out["hourlab"] = page.locator("#hourLab").inner_text()
        out["status"] = page.locator("#status").inner_text()
        out["overflow"] = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        out["firstCard"] = page.locator("#list .card").first.inner_text()[:220]
        page.screenshot(path=str(ROOT / "shot_mobile.png"), full_page=False)

        # distribution des verdicts sur 19 spots x 240 h
        dist = page.evaluate("""() => {
          const B = window.__biscaye, s = B.state;
          const out = {};
          for (const sp of s.spots) for (let i = 0; i < s.hours.length; i++) {
            const hh = Number(s.hours[i].slice(11, 13));
            if (hh < 8 || hh > 18) continue;
            const e = B.evalAt(sp, i);
            if (!e) { out['n/d'] = (out['n/d'] || 0) + 1; continue; }
            const key = ['Flat','Nul','Moyen','Bon','Très bon','Epic'][e.v];
            out[key] = (out[key] || 0) + 1;
          }
          return out;
        }""")
        out["dist_jour"] = dist

        # meilleur spot du jour, par spot : créneau
        summ = page.evaluate("""() => {
          const B = window.__biscaye, s = B.state;
          const rows = s.spots.map(sp => {
            const w = B.windowToday(sp, 0);
            const ev0 = B.evalAt(sp, 0);
            return [sp.name, ev0.shore, ['Flat','Nul','Moyen','Bon','Très bon','Epic'][ev0.v], ev0.score,
                    w ? w.from + '-' + w.to + ' ' + ['Flat','Nul','Moyen','Bon','Très bon','Epic'][w.v] : 'none'];
          });
          return rows;
        }""")
        out["spots_day0"] = summ

        # marée : extrema du spot Côte des Basques, jour 0
        out["tide"] = page.evaluate("""() => {
          const s = window.__biscaye.state; const sp = s.spots.find(x => x.id === 'cote-des-basques');
          const day0 = sp.ext.filter(e => e.k < 24);
          const f = m => { const mm = ((m % 1440) + 1440) % 1440; return String(Math.floor(mm/60)).padStart(2,'0') + 'h' + String(mm%60).padStart(2,'0'); };
          return day0.map(e => e.type + ' ' + f(e.min));
        }""")
        out["sun"] = page.evaluate("() => { const s = window.__biscaye.state.spots[0]; return [s.sunrise[0], s.sunset[0]]; }")

        # ouvrir la fiche du premier spot
        page.locator("#list .card").first.click()
        page.wait_for_selector("#sheet:not([hidden])")
        out["sheet_title"] = page.locator(".shead h2").inner_text()
        out["sheet_verdict"] = page.locator(".dhero .v").inner_text()
        out["sheet_tiles"] = page.locator(".tile").count()
        out["sheet_hmrows"] = page.locator(".hmrow").count()
        out["sheet_cells"] = page.locator(".cells i").count()
        out["sheet_hours"] = page.locator("table.hours tbody tr").count()
        out["sheet_na_cells"] = page.locator(".cells i.na").count()
        page.screenshot(path=str(ROOT / "shot_detail.png"), full_page=False)

        # dernier jour : cases hachurées + fiche en « n/d »
        page.evaluate("() => window.__biscaye.setSlot(9, 12)")
        page.wait_for_timeout(300)
        out["d9_na_cards"] = page.locator("#list .badge", has_text="n/d").count()
        out["d9_detail_verdict"] = page.locator(".dhero .v").inner_text()
        out["d9_hero_hidden"] = page.locator("#hero").evaluate("el => el.hidden")
        page.evaluate("() => window.__biscaye.setSlot(0, 12)")
        page.wait_for_timeout(200)

        # clic sur une cellule de la heatmap (jour 2, heure 6)
        page.locator('.cells i[data-hd="2"][data-hh="6"]').click()
        page.wait_for_timeout(300)
        out["after_cell"] = page.evaluate("() => [window.__biscaye.state.day, window.__biscaye.state.hour]")
        out["after_cell_label"] = page.locator("#hourLab").inner_text()
        # fermer
        page.locator("[data-close]").click()
        page.wait_for_timeout(200)
        out["sheet_hidden"] = page.evaluate("document.getElementById('sheet').hidden")

        # revenir à maintenant
        page.locator("#nowBtn").click()
        page.wait_for_timeout(300)
        out["now_slot"] = page.evaluate("() => [window.__biscaye.state.day, window.__biscaye.state.hour]")

        # niveau : débutant
        page.select_option("#level", "0")
        page.wait_for_timeout(300)
        out["fy_badges"] = page.locator(".fy").count()
        out["fy_trop"] = page.locator(".fy.no").count()
        page.locator("#filtMine").check()
        page.wait_for_timeout(300)
        out["cards_filtered"] = page.locator("#list .card").count()
        page.locator("#filtMine").uncheck()

        # slider d'heure
        page.evaluate("() => { const el = document.getElementById('hour'); el.value = 7; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        page.wait_for_timeout(300)
        out["slider_slot"] = page.evaluate("() => [window.__biscaye.state.day, window.__biscaye.state.hour]")
        out["slider_label"] = page.locator("#hourLab").inner_text()
        page.locator("#nowBtn").click()

        out["errors"] = errs[:12]
        # desktop
        page.set_viewport_size({"width": 1280, "height": 900})
        page.wait_for_timeout(500)
        out["overflow_desktop"] = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        page.screenshot(path=str(ROOT / "shot_desktop.png"), full_page=False)
        b.close()
finally:
    srv.terminate()
print(json.dumps(out, ensure_ascii=False, indent=1))
