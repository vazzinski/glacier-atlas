"""Assemble two self-contained HTML files (both work offline):

dist/index.html  the navigable web atlas (map, glacier pages, charts, CSV downloads, sources)
dist/wall.html   the full-screen touch version for exhibitions (16:9 projection or touch wall)

Each inlines fonts (vendor/fonts, SIL OFL), D3 and topojson-client (vendor/, ISC), the land outline
(data/land-50m.json, Natural Earth via world-atlas), the built data (build/*.json) and its app (src/web/ or src/).
"""
import base64, json, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = os.path.join(ROOT, "vendor"); SRC = os.path.join(ROOT, "src"); DIST = os.path.join(ROOT, "dist")


def font(fam, f, weight, style="normal"):
    b = base64.b64encode(open(os.path.join(V, "fonts", f), "rb").read()).decode()
    return (f"@font-face{{font-family:'{fam}';font-style:{style};font-weight:{weight};font-display:block;"
            f"src:url(data:font/woff2;base64,{b}) format('woff2')}}")


def assemble(tdir, values, fonts, data):
    t = open(os.path.join(tdir, "template.html"), encoding="utf-8").read()
    for k, v in values.items():
        t = t.replace("{{%s}}" % k, str(v))
    rep = {"/*FONTS*/": fonts, "/*CSS*/": open(os.path.join(tdir, "style.css"), encoding="utf-8").read(),
           "/*D3*/": open(os.path.join(V, "d3.min.js"), encoding="utf-8").read(),
           "/*TOPO*/": open(os.path.join(V, "topojson-client.min.js"), encoding="utf-8").read(),
           "/*DATA*/": data["gl"], "/*SEA*/": data["sea"], "/*LAND*/": data["land"],
           "/*APP*/": open(os.path.join(tdir, "app.js"), encoding="utf-8").read()}
    for k, v in rep.items():
        assert k in t, k
        t = t.replace(k, v.replace("</script>", "<\\/script>"))
    assert "{{" not in t.split("<script>")[0], "unfilled placeholder"
    return t


def main():
    gl = open(os.path.join(ROOT, "build", "glaciers.json"), encoding="utf-8").read()
    sea = open(os.path.join(ROOT, "build", "sea.json"), encoding="utf-8").read()
    land = open(os.path.join(ROOT, "data", "land-50m.json"), encoding="utf-8").read()
    man = json.load(open(os.path.join(ROOT, "data", "raw", "sources.json")))
    y1 = json.loads(gl)["global_ref"][-1][0]
    sy1 = json.loads(sea)["years"][-1]
    fonts = (font("Instrument Serif", "instrument-serif-latin-400-normal.woff2", "400")
             + font("Instrument Serif", "instrument-serif-latin-400-italic.woff2", "400", "italic")
             + font("Inter Variable", "inter-latin-wght-normal.woff2", "100 900")
             + font("JetBrains Mono", "jetbrains-mono-latin-400-normal.woff2", "400"))
    values = {"Y1": y1, "SY1": sy1, "SY1N": sy1 + 1, "FOG_DOI": man["fog"]["doi"], "RETRIEVED": man["fog"]["retrieved"]}
    data = {"gl": gl, "sea": sea, "land": land}
    os.makedirs(DIST, exist_ok=True)
    web = assemble(os.path.join(SRC, "web"), values, fonts, data)
    wall = assemble(SRC, values, fonts, data)
    open(os.path.join(DIST, "index.html"), "w", encoding="utf-8").write(web)
    open(os.path.join(DIST, "wall.html"), "w", encoding="utf-8").write(wall)
    for f in ("LEGGIMI.txt",):
        shutil.copyfile(os.path.join(ROOT, f), os.path.join(DIST, f))
    print(f"dist/index.html {len(web) // 1024} KB (web atlas), dist/wall.html {len(wall) // 1024} KB (exhibition), reference series to {y1}")


if __name__ == "__main__":
    main()
