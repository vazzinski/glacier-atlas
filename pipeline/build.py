"""Build build/glaciers.json and build/sea.json from the raw downloads.

Glaciers (WGMS FoG): for each glacier in data/reference_glaciers.csv, annual glaciological mass balance
(m w.e.) from 1970 (or the first measured year), cumulated from a baseline of 0. Years without a measurement
are left out of the sum. Surface areas and measuring agencies come from the same database.

Sea level:
  * GlaMBIE calendar-year glacier mass change (Gt) per region and globally, converted to global mean sea-level
    equivalent with 362.5 Gt per mm (ocean area 3.625e8 km2).
  * NOAA LSA satellite altimetry: annual means of global mean sea level, as rise since the 1993 mean.
Only the Python standard library is needed.
"""
import collections, csv, json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw"); OUT = os.path.join(ROOT, "build")
GT_PER_MM = 362.5
CN = {'US': 'USA', 'CA': 'Canada', 'IS': 'Iceland', 'SJ': 'Norway (Svalbard)', 'NO': 'Norway', 'SE': 'Sweden', 'AT': 'Austria', 'CH': 'Switzerland',
      'ES': 'Spain', 'FR': 'France', 'IT': 'Italy', 'RU': 'Russia', 'KG': 'Kyrgyzstan', 'KZ': 'Kazakhstan', 'CN': 'China', 'BO': 'Bolivia', 'CL': 'Chile',
      'GL': 'Greenland', 'IN': 'India', 'NP': 'Nepal', 'AR': 'Argentina', 'CO': 'Colombia', 'EC': 'Ecuador', 'NZ': 'New Zealand', 'AQ': 'Antarctica'}
GLAMBIE_REGIONS = {'Alaska & Western North America': ['1_alaska', '2_western_canada_us'], 'Arctic Canada': ['3_arctic_canada_north', '4_arctic_canada_south'],
    'Greenland': ['5_greenland_periphery'], 'Iceland': ['6_iceland'], 'Svalbard': ['7_svalbard'], 'Scandinavia': ['8_scandinavia'],
    'European Alps & Pyrenees': ['11_central_europe'], 'Caucasus': ['12_caucasus_middle_east'], 'Central Asia & Altai': ['13_central_asia', '10_north_asia'],
    'Himalaya & Tibet': ['14_south_asia_west', '15_south_asia_east'], 'Tropical Andes': ['16_low_latitudes'], 'Southern Andes': ['17_southern_andes'],
    'New Zealand': ['18_new_zealand'], 'Antarctic Peninsula': ['19_antarctic_and_subantarctic'], 'Russian Arctic (no WGMS glacier on the wall)': ['9_russian_arctic']}


def glaciers():
    ref = [[int(r['Year']), int(r['MB_REF_count']), int(r['REF_regionAVG']), int(r['REF_regionAVG_cum-rel-1970'])]
           for r in csv.DictReader(open(os.path.join(RAW, 'mb_ref.csv'), encoding='utf-8'))]
    last = ref[-1][0]
    G = {r['id']: r for r in csv.DictReader(open(os.path.join(RAW, 'fog', 'glacier.csv'), encoding='utf-8'))}
    mb = collections.defaultdict(dict); area = collections.defaultdict(dict); AG = {}; AGY = {}
    for r in csv.DictReader(open(os.path.join(RAW, 'fog', 'mass_balance.csv'), encoding='utf-8')):
        gid, y = r['glacier_id'], int(r['year'])
        if r['annual_balance']:
            mb[gid][y] = float(r['annual_balance'])
            if r['agencies'] and y >= AGY.get(gid, 0):
                AGY[gid] = y; AG[gid] = r['agencies']
        if r['area']:
            area[gid][y] = float(r['area'])
    out = []
    for row in csv.DictReader(open(os.path.join(ROOT, 'data', 'reference_glaciers.csv'), encoding='utf-8')):
        gid = row['fog_id']; g = G[gid]; s = mb[gid]
        yrs = sorted(y for y in s if 1970 <= y <= last)
        y0 = yrs[0]; base = 1970 if y0 == 1970 else y0 - 1
        ser = [[base, None, 0]]; cum = 0
        for y in range(base + 1, yrs[-1] + 1):
            v = s.get(y)
            if v is not None: cum += v
            ser.append([y, None if v is None else round(v, 3), round(cum, 3)])
        yrs = [y for y in yrs if y > base]
        ar = area[gid]; ay = [y for y in ar if y >= 1970]
        out.append(dict(id=int(gid), name=row['name'], kind=row['kind'], region=row['display_region'], country=row['country'], cc=row['cc'],
                        lat=round(float(g['latitude']), 4), lon=round(float(g['longitude']), 4),
                        first_ever=min(s), base=base, start=yrs[0], agencies=AG.get(gid, ''), end=yrs[-1], n=len(yrs),
                        gaps=sum(1 for r in ser[1:] if r[1] is None),
                        area_first=round(ar[min(ay)] / 1e6, 2) if ay else None, area_first_year=min(ay) if ay else None,
                        area_last=round(ar[max(ay)] / 1e6, 2) if ay else None, area_last_year=max(ay) if ay else None,
                        cum=round(cum, 2), series=ser))
    return dict(glaciers=out, global_ref=ref)


def glambie(fname):
    rows = list(csv.DictReader(open(os.path.join(RAW, 'glambie', fname + '.csv'), encoding='utf-8')))
    return {round(float(r['start_dates'])): r for r in rows}


def sea():
    g = glambie('0_global'); years = sorted(g)
    gt = [float(g[y]['combined_gt']) for y in years]
    cum = 0; mm_cum = []
    for v in gt:
        cum += -v / GT_PER_MM; mm_cum.append(round(cum, 2))
    out = {'gt_per_mm': GT_PER_MM, 'years': years,
           'global': {'gt': [round(v, 1) for v in gt], 'gt_err': [round(float(g[y]['combined_gt_errors']), 1) for y in years],
                      'area_km2': [round(float(g[y]['glacier_area'])) for y in years], 'mm': [round(-v / GT_PER_MM, 3) for v in gt], 'mm_cum': mm_cum},
           'regions': {}}
    for name, fs in GLAMBIE_REGIONS.items():
        regs = [glambie(f) for f in fs]
        rg = [sum(float(r[y]['combined_gt']) for r in regs) for y in years]
        err = [math.sqrt(sum(float(r[y]['combined_gt_errors']) ** 2 for r in regs)) for y in years]
        c = 0; mc = []
        for v in rg:
            c += -v / GT_PER_MM; mc.append(round(c, 2))
        out['regions'][name] = {'glambie': fs, 'gt': [round(v, 1) for v in rg], 'gt_err': [round(v, 1) for v in err], 'mm_cum': mc}
    # NOAA altimetry: mean over the missions available on each date, then calendar-year means
    pts = []
    with open(os.path.join(RAW, 'gmsl.csv'), encoding='utf-8') as f:
        rd = csv.reader(l for l in f if not l.startswith('#'))
        next(rd)
        for r in rd:
            vals = [float(x) for x in r[1:] if x.strip()]
            if vals: pts.append((float(r[0]), sum(vals) / len(vals)))
    by = collections.defaultdict(list)
    for t, v in pts: by[math.floor(t)].append(v)
    full = [y for y in sorted(by) if 1993 <= y and any(t >= y + 0.95 and math.floor(t) == y for t, _ in pts)]
    ann = {y: sum(by[y]) / len(by[y]) for y in full}
    def win(t, h=0.25):
        v = [x for tt, x in pts if t - h <= tt < t + h]; return sum(v) / len(v)
    start, end = years[0], years[-1] + 1
    total = win(float(end)) - win(float(start))
    out['gmsl'] = {'source': 'NOAA Laboratory for Satellite Altimetry, slr_sla_gbl_free_ref_90.csv (TOPEX/Poseidon, Jason-1/2/3, Sentinel-6MF; seasonal signals removed; no GIA correction)',
                   'years': full, 'rise_mm_vs_1993': [round(ann[y] - ann[1993], 1) for y in full],
                   f'rise_{start}_{end}_mm': round(total, 1), 'glacier_share_pct': round(mm_cum[-1] / total * 100, 1)}
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    G = glaciers(); S = sea()
    json.dump(G, open(os.path.join(OUT, 'glaciers.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump(S, open(os.path.join(OUT, 'sea.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f"{len(G['glaciers'])} glaciers, reference series to {G['global_ref'][-1][0]}; "
          f"glaciers added {S['global']['mm_cum'][-1]} mm of sea level in {S['years'][0]}-{S['years'][-1]}; "
          f"altimetry to {S['gmsl']['years'][-1]}, share {S['gmsl']['glacier_share_pct']}%")


if __name__ == '__main__':
    main()
