# Ice Atlas — Glaciers, drop by drop

An open, reproducible atlas of glacier loss and sea-level rise, built entirely from public data.
It follows the 84 WGMS reference and benchmark glaciers since 1970 and shows how much the oceans have risen since 1993
and the share that came from melting glaciers.

It comes in two versions, both single self-contained HTML files (about 1 MB each) that also run offline:

- **`dist/index.html` — the web atlas.** A navigable page: world map of the glaciers (zoom, filter, search), a page for
  each glacier (cumulative and annual balance, surface area, region's contribution to sea level), all glaciers since
  1970 with a sortable ranking, glaciers and the sea, CSV downloads, method and sources. Published on GitHub Pages.
- **`dist/wall.html` — the exhibition wall.** A full-screen 16:9 touch version for projections and touch walls, where
  every glacier is a drop of ice that melts year by year.

## Data sources

| What | Source | Licence / citation |
|---|---|---|
| Annual glaciological mass balance, glacier areas, measuring agencies | WGMS, *Fluctuations of Glaciers Database*, version in `build/sources.json` (currently doi:10.5904/wgms-fog-2026-02-10) | open access, cite WGMS |
| List of reference and benchmark glaciers | WGMS, https://wgms.ch/products_ref_glaciers/ (`data/reference_glaciers.csv`) | cite WGMS |
| World average of reference glaciers (`mb_ref.csv`) | WGMS, https://wgms.ch/global-glacier-state/ | cite WGMS (2023), Global Glacier Change Bulletin No. 5 |
| Glacier mass change by region, 2000–2023 | GlaMBIE (2024), doi:10.5904/wgms-glambie-2024-07; The GlaMBIE Team (2025), *Nature* 639, doi:10.1038/s41586-024-08545-z | cite both |
| Global mean sea level since 1993 | NOAA Laboratory for Satellite Altimetry, `slr_sla_gbl_free_ref_90.csv` | "Altimetry data are provided by the NOAA Laboratory for Satellite Altimetry." |
| Coastlines | Natural Earth via world-atlas (`data/land-50m.json`) | public domain / ISC |

## Method in brief

- **Drops:** cumulative mass balance in metres of water equivalent (m w.e.) since 1970, or since the first measured year
  for younger series; missing years are not counted. Every drop uses the same scale (a full drop = 80 m w.e.).
  Ice thickness ≈ m w.e. / 0.9.
- **World comparison:** the WGMS reference-glacier average, summed over the same years in which each glacier was measured.
- **Sea level:** GlaMBIE mass change converted to sea-level equivalent with 362.5 Gt per mm; global mean sea level as
  annual means of NOAA altimetry relative to the 1993 mean. GlaMBIE covers all glaciers of each region (not only the
  measured ones) and excludes the Greenland and Antarctic ice sheets.

## Reproduce everything

Python 3.9+ and nothing else (standard library only).

```bash
python pipeline/fetch.py    # downloads FoG, mb_ref, GlaMBIE and NOAA into data/raw/ (only new versions)
python pipeline/build.py    # build/glaciers.json and build/sea.json
python pipeline/check.py    # completeness, plausible ranges, sums and unit conversions; stops on any error
python pipeline/render.py   # dist/index.html (web atlas) and dist/wall.html (exhibition), single offline files
```

## Automatic updates

`.github/workflows/update.yml` runs on the 5th of every month and on demand. It looks for a new FoG version on the WGMS
site, a new GlaMBIE release and new NOAA altimetry, rebuilds the file, commits it and publishes it on GitHub Pages
(enable *Settings → Pages → Source: GitHub Actions* once).

## For exhibitions

See `LEGGIMI.txt` (Italian) for kiosk mode, touch hardware and idle behaviour. Keys: `F` fullscreen, `Esc` back.

## How this was made

The code was written with the assistance of an AI model (Anthropic's Claude) and reviewed, tested and is maintained by
the authors. All numbers come from the pipeline above and can be regenerated from the public sources.

## License

Code: MIT (`LICENSE`). Fonts: SIL Open Font License (`vendor/fonts/`). D3 and topojson-client: ISC (`vendor/`).
Data remain under the terms of their providers, listed above.
