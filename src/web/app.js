/* Ice Atlas — navigable web version. Data: window.GDATA (WGMS), window.SEA (GlaMBIE + NOAA), window.LANDTOPO. */
(function () {
const D = window.GDATA, S = window.SEA, GLS = D.glaciers;
const REF = D.global_ref.filter(r => r[0] >= 1970).map(r => ({ y: r[0], n: r[1], ann: r[2] / 1000, cum: r[3] / 1000 }));
const Y0 = 1970, Y1 = REF[REF.length - 1].y;
const SY = S.years, SY0 = SY[0], SY1 = SY[SY.length - 1];
const fmt1 = d3.format(".1f"), fmt0 = d3.format(",.0f"), sgn1 = v => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt1(Math.abs(v));
const $ = s => document.querySelector(s);
const tip = $("#tip");
const showTip = (e, html) => { tip.innerHTML = html; tip.style.opacity = 1; const x = Math.min(e.clientX + 14, innerWidth - 270); tip.style.left = x + "px"; tip.style.top = (e.clientY + 14) + "px"; };
const hideTip = () => { tip.style.opacity = 0; };

// colour: little change = pale ice, large loss = deep blue, extreme = warm
const col = d3.scaleLinear().domain([5, 0, -15, -35, -55, -75]).range(["#f3fbff", "#cdeffd", "#7dd3fc", "#2f86c6", "#6d4bd8", "#ff8a5b"]).clamp(true);
const series = g => g.series.filter(p => p[2] !== null).map(p => ({ y: p[0], b: p[1], c: p[2] }));

// ---------- hero ----------
const lost = GLS.filter(g => g.cum < 0).length, refMean = REF[REF.length - 1].cum;
const share = S.gmsl.glacier_share_pct, glMm = S.global.mm_cum[S.global.mm_cum.length - 1];
$("#lead").innerHTML = `Since 1970, glaciologists have climbed the same glaciers every year to measure how much ice they gain and lose. These are the <b>${GLS.length} glaciers</b> the World Glacier Monitoring Service relies on most. <b>${lost} of them are smaller today</b> than when their records began, and the ice they shed is raising the sea.`;
const stats = [
  [GLS.length, "glaciers with long, reliable records, on every continent with ice"],
  [lost, "of them have lost mass since their records began"],
  [sgn1(refMean) + " m", `average loss of the reference glaciers since 1970, in water equivalent (≈ ${fmt0(-refMean / 0.9)} m of ice)`],
  [fmt0(share) + "%", `of the sea-level rise in ${SY0}–${SY1} came from melting glaciers`]];
$("#hero-stats").innerHTML = stats.map(s => `<div class="stat"><div class="v">${s[0]}</div><div class="l">${s[1]}</div></div>`).join("");

// ---------- map ----------
const W = 960, H = 500;
const proj = d3.geoEqualEarth().fitExtent([[6, 6], [W - 6, H - 6]], { type: "Sphere" });
const path = d3.geoPath(proj);
const map = d3.select("#map").attr("viewBox", `0 0 ${W} ${H}`);
const gz = map.append("g");
gz.append("path").attr("class", "sphere").attr("d", path({ type: "Sphere" }));
gz.append("path").attr("class", "graticule").attr("d", path(d3.geoGraticule10()));
const land = topojson.feature(window.LANDTOPO, window.LANDTOPO.objects.land);
gz.append("path").attr("class", "land").attr("d", path(land));
const drop = d3.symbol().type({ draw(ctx, size) { const r = Math.sqrt(size / 3.2); ctx.moveTo(0, -2.1 * r); ctx.bezierCurveTo(r * .6, -1.2 * r, r, -.4 * r, r, .25 * r); ctx.arc(0, .25 * r, r, 0, Math.PI); ctx.bezierCurveTo(-r, -.4 * r, -r * .6, -1.2 * r, 0, -2.1 * r); ctx.closePath(); } });
let kScale = 1;
const gls = gz.append("g").selectAll("path").data(GLS.slice().sort((a, b) => b.cum - a.cum)).join("path")
  .attr("class", "gl").attr("fill", g => col(g.cum))
  .attr("transform", g => { const [x, y] = proj([g.lon, g.lat]); return `translate(${x},${y})`; })
  .attr("d", drop.size(70))
  .on("mousemove", (e, g) => showTip(e, `<b>${g.name}</b> · ${g.country}<br>${sgn1(g.cum)} m w.e. since ${g.base}`))
  .on("mouseleave", hideTip)
  .on("click", (e, g) => select(g.id, true));
const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [W, H]]).on("zoom", e => {
  kScale = e.transform.k; gz.attr("transform", e.transform);
  gls.attr("d", drop.size(70 / Math.pow(kScale, 1.2))).attr("stroke-width", .8 / kScale);
});
map.call(zoom).on("dblclick.zoom", null);
// legend
(function legend() {
  const w = 260, el = d3.select("#map-legend");
  const svg = el.append("svg").attr("width", w).attr("height", 34);
  const gr = svg.append("defs").append("linearGradient").attr("id", "lg");
  d3.range(0, 1.001, .1).forEach(t => gr.append("stop").attr("offset", t).attr("stop-color", col(5 - t * 80)));
  svg.append("rect").attr("x", 0).attr("y", 4).attr("width", w).attr("height", 9).attr("rx", 4).attr("fill", "url(#lg)");
  const x = d3.scaleLinear().domain([5, -75]).range([0, w]);
  svg.append("g").attr("transform", "translate(0,15)").attr("class", "axis").call(d3.axisBottom(x).tickValues([0, -20, -40, -60]).tickSize(3).tickFormat(d => d === 0 ? "0" : "−" + Math.abs(d))).select(".domain").remove();
  el.append("span").text("m water equivalent since 1970 · scroll or pinch to zoom · tap a drop");
})();

// filter chips
let kind = "all";
document.querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
  kind = b.dataset.kind;
  document.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c === b));
  gls.classed("dim", g => kind !== "all" && g.kind !== kind);
}));
// picker
const pick = $("#pick");
GLS.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach(g => { const o = document.createElement("option"); o.value = g.id; o.textContent = `${g.name} (${g.country})`; pick.appendChild(o); });
pick.addEventListener("change", () => select(+pick.value, false));

// ---------- detail ----------
const byId = new Map(GLS.map(g => [g.id, g]));
function select(id, fromMap) {
  const g = byId.get(id); if (!g) return;
  pick.value = id;
  gls.classed("sel", d => d.id === id).filter(d => d.id === id).raise();
  history.replaceState(null, "", "#g=" + id);
  renderDetail(g);
  if (!fromMap && innerWidth < 980) document.getElementById("detail").scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderDetail(g) {
  const s = series(g), meas = s.filter(p => p.b !== null);
  const mean = (a, b) => { const v = meas.filter(p => p.y >= a && p.y <= b).map(p => p.b); return v.length ? d3.mean(v) : null; };
  const early = mean(g.start, g.start + 9), late = mean(Y1 - 9, Y1);
  const area = g.area_first && g.area_last ? { a: g.area_first, b: g.area_last, pct: (g.area_last / g.area_first - 1) * 100 } : null;
  const reg = S.regions[g.region], regMm = reg ? reg.mm_cum[reg.mm_cum.length - 1] : null;
  const facts = [
    [`${g.start}–${g.end}`, `measured years since ${g.base} (${g.n} values${g.gaps ? `, ${g.gaps} gap${g.gaps > 1 ? "s" : ""}` : ", no gaps"})`],
    area ? [`${sgn1(area.pct).replace(".0", "")}%`, `surface area, ${fmt1(area.a)} km² (${g.area_first_year}) → ${fmt1(area.b)} km² (${g.area_last_year})`] : ["–", "no area measurements"],
    early !== null ? [sgn1(early), `m w.e. per year, average of its first ten years (${g.start}–${g.start + 9})`] : ["–", "first decade not measured"],
    late !== null ? [sgn1(late), `m w.e. per year, average of the last ten years (${Y1 - 9}–${Y1})`] : ["–", "last decade not measured"]];
  $("#detail").innerHTML = `
    <div><span class="tag">${g.kind} glacier</span><span class="tag">WGMS ${g.id}</span></div>
    <h2>${g.name}</h2>
    <div class="meta">${g.country} · ${g.region} · ${fmt1(g.lat)}°, ${fmt1(g.lon)}°</div>
    <div class="big"><span class="v">${sgn1(g.cum)}</span><span class="u">m water equivalent since ${g.base}</span></div>
    <div class="small">${g.cum < 0 ? `about ${fmt0(-g.cum / 0.9)} m of ice thickness lost, averaged over the whole glacier` : "slightly more ice than at the start of its record"}</div>
    <svg id="g-chart" role="img" aria-label="Cumulative and annual mass balance of ${g.name}"></svg><div class="g-legend" id="g-legend"></div>
    <div class="facts">${facts.map(f => `<div class="fact"><div class="v">${f[0]}</div><div class="l">${f[1]}</div></div>`).join("")}</div>
    ${regMm !== null ? `<p>Glaciers of the <b>${g.region}</b> region added <b>${fmt1(regMm)} mm</b> to global sea level in ${SY0}–${SY1} (GlaMBIE).</p>` : ""}
    <p class="small">Measured by: ${g.agencies.replace(/^\d+\.\s*/, "").replace(/\s*\d+\.\s*/g, "; ").replace(/\s*\|\s*/g, "; ").replace(/;\s*;/g, ";")}</p>`;
  drawGlacier(g, s);
}
function drawGlacier(g, s) {
  const w = 460, m = { t: 10, r: 12, b: 24, l: 40 }, h = 200, hb = 92;
  const c = col(Math.min(g.cum, -20));
  const x = d3.scaleLinear().domain([Y0 - .5, Y1 + .5]).range([m.l, w - m.r]);
  const lo = Math.min(d3.min(s, p => p.c), d3.min(REF, r => r.cum), -5), hi = Math.max(d3.max(s, p => p.c), 2);
  const y = d3.scaleLinear().domain([lo * 1.05, hi + 1]).nice().range([h - m.b, m.t]);
  const svg = d3.select("#g-chart").attr("viewBox", `0 0 ${w} ${h + hb}`).style("width", "100%").style("margin-top", "12px");
  svg.append("g").attr("class", "gridline").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "rgba(255,255,255,.3)");
  svg.append("path").datum(REF).attr("fill", "none").attr("stroke", "#9aa6b8").attr("stroke-dasharray", "4 3").attr("stroke-width", 1.4)
    .attr("d", d3.line().x(r => x(r.y)).y(r => y(r.cum)));
  svg.append("path").datum(s).attr("fill", "none").attr("stroke", c).attr("stroke-width", 2.6)
    .attr("d", d3.line().defined(p => p.c !== null).x(p => x(p.y)).y(p => y(p.c)));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5));
  // annual balance, own panel below
  const bm = b => Math.max(4, Math.ceil(d3.max(s, p => p.b === null ? 0 : Math.abs(p.b))));
  const yb = d3.scaleLinear().domain([-bm(), bm()]).range([h + hb - 18, h + 14]);
  const bw = Math.max(1, (x(1) - x(0)) * .72);
  const gb = svg.append("g");
  gb.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", yb(0)).attr("y2", yb(0)).attr("stroke", "rgba(255,255,255,.3)");
  gb.selectAll("rect").data(s.filter(p => p.b !== null)).join("rect")
    .attr("x", p => x(p.y) - bw / 2).attr("width", bw).attr("y", p => yb(Math.max(0, p.b))).attr("height", p => Math.max(.6, Math.abs(yb(p.b) - yb(0))))
    .attr("fill", p => p.b < 0 ? "#38bdf8" : "#e8f6fd");
  gb.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yb).ticks(3));
  gb.append("text").attr("x", m.l + 4).attr("y", h + 10).attr("fill", "#9aa6b8").attr("font-size", 11).text("annual balance (m w.e.): blue = loss, white = gain");
  // hover
  const hl = svg.append("line").attr("stroke", "rgba(255,255,255,.35)").attr("y1", m.t).attr("y2", h + hb - 18).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h + hb - 18 - m.t).attr("fill", "transparent")
    .on("mousemove", e => {
      const yr = Math.round(x.invert(d3.pointer(e)[0])), p = s.find(q => q.y === yr), r = REF.find(q => q.y === yr);
      if (!p) return hideTip(); hl.attr("x1", x(yr)).attr("x2", x(yr)).style("opacity", 1);
      showTip(e, `<b>${yr}</b><br>annual: ${p.b === null ? "not measured" : sgn1(p.b) + " m w.e."}<br>since ${g.base}: ${p.c === null ? "–" : sgn1(p.c) + " m w.e."}${r ? `<br>reference mean: ${sgn1(r.cum)}` : ""}`);
    })
    .on("mouseleave", () => { hl.style("opacity", 0); hideTip(); });
  d3.select("#g-legend").html(`<span><i style="background:${c}"></i>${g.name}, cumulative (m w.e.)</span><span><i class="dash"></i>reference-glacier mean</span>`);
}

// ---------- all glaciers ----------
(function allChart() {
  $("#all-lead").innerHTML = `Each line is one glacier, starting at zero in 1970 or when its measurements began. The bold line is the average of the reference glaciers measured each year. Hover to read a line, click to open the glacier on the map.`;
  const w = 1200, h = 470, m = { t: 16, r: 175, b: 30, l: 50 };
  const svg = d3.select("#all-chart").attr("viewBox", `0 0 ${w} ${h}`);
  const x = d3.scaleLinear().domain([Y0, Y1]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([d3.min(GLS, g => g.cum) - 3, d3.max(GLS, g => d3.max(series(g), p => p.c)) + 2]).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "gridline").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(8).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "rgba(255,255,255,.3)");
  const line = d3.line().defined(p => p.c !== null).x(p => x(p.y)).y(p => y(p.c));
  const lab = svg.append("text").attr("font-size", 13).attr("fill", "#eef3f8");
  const lines = svg.append("g").selectAll("path").data(GLS).join("path").attr("fill", "none")
    .attr("stroke", g => g.kind === "reference" ? "rgba(154,166,184,.55)" : "rgba(154,166,184,.28)").attr("stroke-width", 1).attr("d", g => line(series(g)));
  svg.append("g").selectAll("path").data(GLS).join("path").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 9).style("cursor", "pointer")
    .attr("d", g => line(series(g)))
    .on("mouseenter", (e, g) => { lines.filter(d => d === g).raise().attr("stroke", col(Math.min(g.cum, -20))).attr("stroke-width", 2.6); const s = series(g), l = s[s.length - 1]; lab.attr("x", x(l.y) + 6).attr("y", y(l.c) + 4).text(g.name); })
    .on("mousemove", (e, g) => showTip(e, `<b>${g.name}</b> · ${g.country}<br>${sgn1(g.cum)} m w.e. since ${g.base}`))
    .on("mouseleave", (e, g) => { lines.filter(d => d === g).attr("stroke", g.kind === "reference" ? "rgba(154,166,184,.55)" : "rgba(154,166,184,.28)").attr("stroke-width", 1); lab.text(""); hideTip(); })
    .on("click", (e, g) => { select(g.id, false); document.getElementById("explore").scrollIntoView({ behavior: "smooth" }); });
  svg.append("path").datum(REF).attr("fill", "none").attr("stroke", "#eef3f8").attr("stroke-width", 3).attr("pointer-events", "none").attr("d", d3.line().x(r => x(r.y)).y(r => y(r.cum)));
  const last = REF[REF.length - 1];
  svg.append("text").attr("x", x(last.y) + 6).attr("y", y(last.cum) + 4).attr("fill", "#eef3f8").attr("font-size", 13).text(`Reference mean ${sgn1(last.cum)}`);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(10).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(8));
  svg.append("text").attr("x", m.l + 4).attr("y", m.t + 4).attr("fill", "#9aa6b8").attr("font-size", 12).text("cumulative mass balance (m water equivalent)");
})();

// ---------- ranking table ----------
(function rank() {
  const rows = GLS.map(g => ({ id: g.id, name: g.name, country: g.country, region: g.region, kind: g.kind, years: g.end - g.start + 1, cum: g.cum }));
  const mx = d3.max(rows, r => Math.abs(r.cum));
  let key = "cum", asc = true;
  const tb = document.querySelector("#rank tbody");
  function draw() {
    rows.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (asc ? 1 : -1));
    tb.innerHTML = rows.map(r => `<tr data-id="${r.id}"><td>${r.name}</td><td>${r.country}</td><td>${r.region}</td><td>${r.kind}</td><td class="num">${r.years} yr</td><td class="num">${sgn1(r.cum)}<span class="bar" style="width:${Math.abs(r.cum) / mx * 90}px;${r.cum > 0 ? "background:#cdeffd" : ""}"></span></td></tr>`).join("");
  }
  document.querySelectorAll("#rank th").forEach(th => th.addEventListener("click", () => { const k = th.dataset.k; asc = key === k ? !asc : k !== "years"; key = k; draw(); }));
  tb.addEventListener("click", e => { const tr = e.target.closest("tr"); if (!tr) return; select(+tr.dataset.id, false); document.getElementById("explore").scrollIntoView({ behavior: "smooth" }); });
  draw();
})();

// ---------- sea level ----------
(function sea() {
  const G = S.gmsl, gy = G.years, rise = G.rise_mm_vs_1993;
  const i99 = gy.indexOf(1999), i00 = gy.indexOf(2000), base = (rise[i99] + rise[i00]) / 2;
  const alt = gy.map((y, i) => ({ x: y + .5, v: rise[i] - base })).filter(p => p.x >= 2000);
  const err = S.global.gt_err; let acc = 0;
  const gl = [{ x: 2000, v: 0, s: 0 }].concat(SY.map((y, i) => { acc += err[i] * err[i]; return { x: y + 1, v: S.global.mm_cum[i], s: Math.sqrt(acc) / S.gt_per_mm }; }));
  $("#sea-lead").innerHTML = `Satellites show global mean sea level rising by <b>${fmt1(S.gmsl.rise_2000_2024_mm)} mm</b> between ${SY0} and ${SY1 + 1}. Over the same years the world's glaciers lost about <b>${fmt0(-d3.sum(S.global.gt))} billion tonnes</b> of ice, enough to raise the sea by <b>${fmt1(glMm)} mm</b>: roughly <b>${fmt0(share)}%</b> of the total. The rest comes mostly from warming ocean water and the ice sheets of Greenland and Antarctica.`;
  const w = 600, h = 360, m = { t: 14, r: 150, b: 30, l: 42 };
  const svg = d3.select("#sea-chart").attr("viewBox", `0 0 ${w} ${h}`);
  const x = d3.scaleLinear().domain([2000, d3.max(alt, p => p.x)]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([-3, d3.max(alt, p => p.v) * 1.05]).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "gridline").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("path").datum(gl).attr("fill", "rgba(56,189,248,.25)").attr("d", d3.area().x(p => x(p.x)).y0(y(0)).y1(p => y(p.v)));
  svg.append("path").datum(gl).attr("fill", "rgba(205,239,253,.25)").attr("d", d3.area().x(p => x(p.x)).y0(p => y(p.v - p.s)).y1(p => y(p.v + p.s)));
  svg.append("path").datum(gl).attr("fill", "none").attr("stroke", "#7dd3fc").attr("stroke-width", 2).attr("d", d3.line().x(p => x(p.x)).y(p => y(p.v)));
  svg.append("path").datum(alt).attr("fill", "none").attr("stroke", "#5ea8ff").attr("stroke-width", 2.4).attr("d", d3.line().x(p => x(p.x)).y(p => y(p.v)));
  svg.append("g").selectAll("circle").data(alt).join("circle").attr("r", 2.5).attr("cx", p => x(p.x)).attr("cy", p => y(p.v)).attr("fill", "#5ea8ff");
  const la = alt[alt.length - 1], lg = gl[gl.length - 1];
  svg.append("text").attr("x", x(la.x) + 6).attr("y", y(la.v) + 4).attr("fill", "#5ea8ff").attr("font-size", 12.5).text(`Sea level +${fmt0(la.v)} mm (${Math.floor(la.x)})`);
  svg.append("text").attr("x", x(lg.x) + 6).attr("y", y(lg.v) + 4).attr("fill", "#7dd3fc").attr("font-size", 12.5).text(`Glaciers +${fmt1(lg.v)} mm`);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6));
  svg.append("text").attr("x", m.l + 4).attr("y", m.t + 4).attr("fill", "#9aa6b8").attr("font-size", 12).text("mm since 1 January 2000 · band: glacier uncertainty (±1σ)");
  // regions
  const R = Object.entries(S.regions).map(([k, r]) => ({ k: k.replace(/\s*\(.*\)/, ""), v: r.mm_cum[r.mm_cum.length - 1] })).sort((a, b) => b.v - a.v);
  const w2 = 600, rh = 22, m2 = { t: 6, r: 60, b: 24, l: 190 }, h2 = m2.t + m2.b + R.length * rh;
  const s2 = d3.select("#region-chart").attr("viewBox", `0 0 ${w2} ${h2}`);
  const x2 = d3.scaleLinear().domain([Math.min(0, d3.min(R, r => r.v)), d3.max(R, r => r.v)]).nice().range([m2.l, w2 - m2.r]);
  const y2 = d3.scaleBand().domain(R.map(r => r.k)).range([m2.t, h2 - m2.b]).padding(.25);
  s2.append("g").selectAll("rect").data(R).join("rect").attr("x", r => x2(Math.min(0, r.v))).attr("y", r => y2(r.k)).attr("height", y2.bandwidth())
    .attr("width", r => Math.abs(x2(r.v) - x2(0))).attr("rx", 3).attr("fill", "#38bdf8");
  s2.append("g").selectAll("text").data(R).join("text").attr("x", r => x2(Math.max(0, r.v)) + 5).attr("y", r => y2(r.k) + y2.bandwidth() / 2 + 4).attr("fill", "#d4dce8").attr("font-size", 12).text(r => fmt1(r.v));
  s2.append("g").attr("class", "axis").attr("transform", `translate(${m2.l},0)`).call(d3.axisLeft(y2).tickSize(0)).select(".domain").remove();
  s2.append("g").attr("class", "axis").attr("transform", `translate(0,${h2 - m2.b})`).call(d3.axisBottom(x2).ticks(5));
})();

// ---------- downloads ----------
const csv = rows => rows.map(r => r.map(v => v === null || v === undefined ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(",")).join("\n");
const save = (name, text) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const DL = {
  summary: () => save("ice_atlas_glaciers.csv", csv([["wgms_id", "name", "type", "country", "region", "lat", "lon", "baseline_year", "first_year", "last_year", "measured_years", "gaps", "cumulative_m_we", "area_first_km2", "area_first_year", "area_last_km2", "area_last_year"]]
    .concat(GLS.map(g => [g.id, g.name, g.kind, g.country, g.region, g.lat, g.lon, g.base, g.start, g.end, g.n, g.gaps, g.cum, g.area_first, g.area_first_year, g.area_last, g.area_last_year])))),
  annual: () => save("ice_atlas_annual_balance.csv", csv([["wgms_id", "name", "year", "annual_balance_m_we", "cumulative_m_we"]].concat(GLS.flatMap(g => g.series.map(p => [g.id, g.name, p[0], p[1], p[2]]))))),
  reference: () => save("ice_atlas_reference_mean.csv", csv([["year", "glaciers_measured", "mean_annual_balance_mm_we", "cumulative_mm_we"]].concat(D.global_ref.filter(r => r[0] >= 1970)))),
  sea: () => save("ice_atlas_sea_level.csv", csv([["year", "glacier_change_gt", "glacier_change_gt_uncertainty", "glacier_sea_level_mm", "glacier_sea_level_cumulative_mm"]].concat(SY.map((y, i) => [y, S.global.gt[i], S.global.gt_err[i], S.global.mm[i], S.global.mm_cum[i]])))
    + "\n\n" + csv([["year", "gmsl_rise_mm_vs_1993_NOAA_LSA"]].concat(S.gmsl.years.map((y, i) => [y, S.gmsl.rise_mm_vs_1993[i]]))))
};
document.querySelectorAll("[data-dl]").forEach(b => b.addEventListener("click", () => DL[b.dataset.dl]()));

// ---------- start ----------
const fromHash = +(location.hash.match(/g=(\d+)/) || [])[1];
const start = byId.get(fromHash) || GLS.find(g => g.name === "Caresèr") || GLS[0];
select(start.id, true);
})();
