"""Sanity checks on the built data (run after build.py, before render.py).

Exit code 1 if anything is off, so the workflow stops and the live site keeps its previous version.
Standard library only.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = json.load(open(os.path.join(ROOT, "build", "glaciers.json"), encoding="utf-8"))
S = json.load(open(os.path.join(ROOT, "build", "sea.json"), encoding="utf-8"))
errors = []
err = errors.append
TOL = 0.015  # values are stored to 2 decimals

# ---- glaciers: completeness ----
gl = G["glaciers"]
kinds = [g["kind"] for g in gl]
if len(gl) != 84: err(f"{len(gl)} glaciers instead of 84")
if kinds.count("reference") != 61 or kinds.count("benchmark") != 23:
    err(f"{kinds.count('reference')} reference / {kinds.count('benchmark')} benchmark instead of 61 / 23")
if len({g["id"] for g in gl}) != len(gl): err("duplicate glacier ids")

# ---- glaciers: plausibility and internal consistency ----
for g in gl:
    name, ser = g["name"], g["series"]
    years = [p[0] for p in ser]
    if years != list(range(years[0], years[0] + len(years))): err(f"{name}: years not consecutive")
    if years[0] != g["base"] or ser[0][2] != 0: err(f"{name}: series does not start at 0 in the base year {g['base']}")
    run, n, flagged = 0.0, 0, False
    for y, b, cum in ser[1:]:
        if b is not None:
            if not -8 <= b <= 8: err(f"{name} {y}: annual balance {b} m w.e. outside ±8")
            run += b; n += 1
        if not flagged and cum is not None and abs(cum - run) > TOL * max(1, n):
            err(f"{name} {y}: cumulative {cum} differs from running sum {run:.2f}"); flagged = True
    if n != g["n"]: err(f"{name}: {n} measured years but n = {g['n']}")
    if abs(run - g["cum"]) > TOL * max(1, n): err(f"{name}: final cumulative {g['cum']} differs from sum {run:.2f}")
    if not -150 <= g["cum"] <= 50: err(f"{name}: implausible cumulative balance {g['cum']}")

# ---- reference-glacier aggregate ----
ref = [r for r in G["global_ref"] if r[0] >= 1970]
yrs = [r[0] for r in ref]
if yrs != list(range(1970, 1970 + len(yrs))): err("reference aggregate: years not consecutive from 1970")
if ref and ref[0][3] != 0: err("reference aggregate does not start at 0 in 1970")
run = 0
for y, nglac, bal, cum in ref[1:]:
    if not 1 <= nglac <= 61: err(f"reference aggregate {y}: {nglac} glaciers")
    if not -3000 <= bal <= 3000: err(f"reference aggregate {y}: mean balance {bal} mm w.e.")
    run += bal
    if abs(cum - run) > 1 * len(ref): err(f"reference aggregate {y}: cumulative {cum} differs from running sum {run}"); break

# ---- GlaMBIE: completeness and unit conversion ----
gpm = S["gt_per_mm"]
if gpm != 362.5: err(f"Gt per mm is {gpm}, expected 362.5")
sy = S["years"]
if sy[0] != 2000 or sy != list(range(2000, 2000 + len(sy))): err("GlaMBIE years not consecutive from 2000")
glob = S["global"]
for k in ("gt", "gt_err", "mm", "mm_cum"):
    if len(glob[k]) != len(sy): err(f"GlaMBIE global {k}: {len(glob[k])} values for {len(sy)} years")
run = 0.0
for i, y in enumerate(sy):
    gt, mm = glob["gt"][i], glob["mm"][i]
    if not -1500 <= gt <= 200: err(f"GlaMBIE {y}: implausible global change {gt} Gt")
    if glob["gt_err"][i] <= 0: err(f"GlaMBIE {y}: non-positive uncertainty")
    if abs(mm - (-gt / gpm)) > 0.01: err(f"GlaMBIE {y}: {mm} mm does not match {gt} Gt / {gpm}")
    run += mm
    if abs(glob["mm_cum"][i] - run) > 0.01 * (i + 1): err(f"GlaMBIE {y}: cumulative {glob['mm_cum'][i]} differs from running sum {run:.2f}"); break
for name, r in S["regions"].items():
    if len(r["gt"]) != len(sy): err(f"GlaMBIE region {name}: {len(r['gt'])} values for {len(sy)} years")

# ---- NOAA altimetry and glacier share ----
gm = S["gmsl"]
ay = gm["years"]
if ay[0] != 1993 or ay != list(range(1993, 1993 + len(ay))): err("altimetry years not consecutive from 1993")
rise = gm["rise_mm_vs_1993"]
if len(rise) != len(ay) or rise[0] != 0: err("altimetry series incomplete or not relative to 1993")
if any(not -20 <= v <= 400 for v in rise): err("altimetry rise outside -20..400 mm")
share = glob["mm_cum"][-1] / gm["rise_2000_2024_mm"] * 100
if abs(share - gm["glacier_share_pct"]) > 0.1: err(f"glacier share {gm['glacier_share_pct']}% differs from recomputed {share:.1f}%")
if not 5 <= share <= 60: err(f"implausible glacier share {share:.1f}%")

if errors:
    print("\n".join(errors[:50])); sys.exit(1)
print(f"checks passed: {len(gl)} glaciers, reference aggregate 1970-{yrs[-1]}, "
      f"GlaMBIE {sy[0]}-{sy[-1]}, altimetry {ay[0]}-{ay[-1]}, glacier share {share:.1f}%")
