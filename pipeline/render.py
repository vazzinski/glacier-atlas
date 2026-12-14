"""Assemble the exhibition wall as ONE self-contained HTML file (works offline): dist/index.html.

Inlines fonts (vendor/fonts, SIL OFL), D3 and topojson-client (vendor/, ISC), the land outline
(data/land-50m.json, Natural Earth via world-atlas), the built data (build/*.json) and the app (src/).
"""
import base64, json, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = os.path.join(ROOT, "vendor"); SRC = os.path.join(ROOT, "src"); DIST = os.path.join(ROOT, "dist")


def font(fam, f, weight, style="normal"):
    b = base64.b64encode(open(os.path.join(V, "fonts", f), "rb").read()).decode()
    return (f"@font-face{{font-family:'{fam}';font-style:{style};font-weight:{weight};font-display:block;"
            f"src:url(data:font/woff2;base64,{b}) format('woff2')}}")


def main():
    gl = open(os.path.join(ROOT, "build", "glaciers.json"), encoding="utf-8").read()
    man = json.load(open(os.path.join(ROOT, "data", "raw", "sources.json")))
    y1 = json.loads(gl)["global_ref"][-1][0]
    fonts = (font("Instrument Serif", "instrument-serif-latin-400-normal.woff2", "400")
             + font("Instrument Serif", "instrument-serif-latin-400-italic.woff2", "400", "italic")
             + font("Inter Variable", "inter-latin-wght-normal.woff2", "100 900")
             + font("JetBrains Mono", "jetbrains-mono-latin-400-normal.woff2", "400"))
    t = open(os.path.join(SRC, "template.html"), encoding="utf-8").read()
    t = t.replace("{{Y1}}", str(y1)).replace("{{FOG_DOI}}", man["fog"]["doi"])
    rep = {"/*FONTS*/": fonts, "/*CSS*/": open(os.path.join(SRC, "style.css"), encoding="utf-8").read(),
           "/*D3*/": open(os.path.join(V, "d3.min.js"), encoding="utf-8").read(),
           "/*TOPO*/": open(os.path.join(V, "topojson-client.min.js"), encoding="utf-8").read(),
           "/*DATA*/": gl, "/*SEA*/": open(os.path.join(ROOT, "build", "sea.json"), encoding="utf-8").read(),
           "/*LAND*/": open(os.path.join(ROOT, "data", "land-50m.json"), encoding="utf-8").read(),
           "/*APP*/": open(os.path.join(SRC, "app.js"), encoding="utf-8").read()}
    for k, v in rep.items():
        assert k in t, k
        t = t.replace(k, v.replace("</script>", "<\\/script>"))
    assert "{{" not in t.split("<script>")[0], "unfilled placeholder"
    os.makedirs(DIST, exist_ok=True)
    open(os.path.join(DIST, "index.html"), "w", encoding="utf-8").write(t)
    for f in ("LEGGIMI.txt",):
        shutil.copyfile(os.path.join(ROOT, f), os.path.join(DIST, f))
    print(f"dist/index.html {len(t) // 1024} KB, reference series to {y1}")


if __name__ == "__main__":
    main()
