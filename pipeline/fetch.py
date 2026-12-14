"""Download the public datasets behind the Ice Atlas (only when a new version is published).

  WGMS Fluctuations of Glaciers (FoG) database  -> data/raw/fog/        (newest version listed by WGMS)
  WGMS reference-glacier global series mb_ref   -> data/raw/mb_ref.csv
  GlaMBIE regional/global glacier mass change    -> data/raw/glambie/
  NOAA LSA global mean sea level (altimetry)     -> data/raw/gmsl.csv
A manifest with versions, URLs and dates is written to data/raw/sources.json.
Only the Python standard library is needed.
"""
import datetime, html, io, json, os, re, sys, time, urllib.request, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
UA = {"User-Agent": "glacier-atlas (Vert Project) pipeline"}
WGMS_VERSIONS = "https://wgms.ch/data_databaseversions/"
WGMS_STATE = "https://wgms.ch/global-glacier-state/"
WGMS_GLAMBIE = "https://wgms.ch/data_glambie/"
NOAA_GMSL = "https://www.star.nesdis.noaa.gov/socd/lsa/SeaLevelRise/slr/slr_sla_gbl_free_ref_90.csv"


def get(url, tries=5):
    for t in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                return r.read()
        except Exception as e:
            print(f"   retry {t + 1}: {e}", flush=True); time.sleep(10 * (t + 1))
    raise SystemExit("download failed: " + url)


def links(page_url, pattern):
    page = get(page_url).decode("utf-8", "replace")
    return [html.unescape(m) for m in re.findall(r'href="([^"]*' + pattern + r'[^"]*)"', page)]


def main():
    os.makedirs(RAW, exist_ok=True)
    man_p = os.path.join(RAW, "sources.json")
    man = json.load(open(man_p)) if os.path.exists(man_p) else {}
    today = datetime.date.today().isoformat()

    # 1. FoG: the versions page lists the newest zip first
    fog_url = next(u for u in links(WGMS_VERSIONS, r"DOI-WGMS-FoG-[0-9-]+[a-z]?\.zip"))
    version = re.search(r"FoG-([0-9-]+[a-z]?)\.zip", fog_url).group(1)
    fog_dir = os.path.join(RAW, "fog")
    if man.get("fog", {}).get("version") != version or not os.path.exists(os.path.join(fog_dir, "mass_balance.csv")):
        print("FoG", version, "downloading", flush=True)
        z = zipfile.ZipFile(io.BytesIO(get(fog_url)))
        os.makedirs(fog_dir, exist_ok=True)
        for name in z.namelist():
            if name.endswith(("data/glacier.csv", "data/mass_balance.csv")):
                open(os.path.join(fog_dir, os.path.basename(name)), "wb").write(z.read(name))
        man["fog"] = {"version": version, "doi": "10.5904/wgms-fog-" + version, "url": fog_url, "retrieved": today}
    else:
        print("FoG", version, "already here")

    # 2. reference-glacier global series (its URL carries the database version)
    ref_url = links(WGMS_STATE, r"mb_ref\.csv")[0]
    if man.get("mb_ref", {}).get("url") != ref_url or not os.path.exists(os.path.join(RAW, "mb_ref.csv")):
        open(os.path.join(RAW, "mb_ref.csv"), "wb").write(get(ref_url))
        man["mb_ref"] = {"url": ref_url, "retrieved": today}

    # 3. GlaMBIE
    gl_url = links(WGMS_GLAMBIE, r"GlaMBIE[^\"]*\.zip")[0]
    gl_dir = os.path.join(RAW, "glambie")
    if man.get("glambie", {}).get("url") != gl_url or not os.path.isdir(gl_dir):
        print("GlaMBIE downloading", flush=True)
        z = zipfile.ZipFile(io.BytesIO(get(gl_url)))
        os.makedirs(gl_dir, exist_ok=True)
        for name in z.namelist():
            if "/calendar_years/" in name and name.endswith(".csv"):
                open(os.path.join(gl_dir, os.path.basename(name)), "wb").write(z.read(name))
        doi = re.search(r"DOI_([0-9.]+)_(wgms-glambie-[0-9-]+)", gl_url)
        man["glambie"] = {"url": gl_url, "doi": f"{doi.group(1)}/{doi.group(2)}" if doi else None, "retrieved": today}

    # 4. NOAA sea level (small file, refreshed every run)
    open(os.path.join(RAW, "gmsl.csv"), "wb").write(get(NOAA_GMSL))
    man["noaa_gmsl"] = {"url": NOAA_GMSL, "retrieved": today}

    json.dump(man, open(man_p, "w"), indent=1)
    print(json.dumps(man, indent=1))


if __name__ == "__main__":
    main()
