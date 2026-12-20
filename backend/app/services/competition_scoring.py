"""Competition result scoring & Piste competition evaluation (ported from v2, simplified).

Per result (compresults row) – computed on save, stored in the v2 columns:
  * AveragePoints      = Points / dives (agedives by sex × category × discipline)
  * JEM/EM/WM + %      = reached limit (selectionpoints by sex × discipline × category × year) and % of it
  * NationalTeam       = competition qual-National AND (Jugend C/D: % of age reference >= 90 ; else: % of JEM limit >= 90)
  * RegionalTeam       = competition qual-Regional AND % of age reference (PisteRefPoints) >= 70, no synchro for Jugend C/D
  * PisteRefPoints{Y}% = Points / reference(discipline, sex, age) * 100   (age 8..19, no Elite, no 1m/3m synchro for C/D)
  Thresholds (90 / 70) come from the "kaderthresholds" rows; last year of Jugend C (age 13) uses 100 % for national.

Per athlete & Piste year (computed on the fly, nothing stored):
  * Top 3 results of the year by PisteRefPoints% (all heights together – product owner decision 2026-12-20)
  * refaverage (mean of the 3 %)      -> competition points (scoretable CompPerfPointsCalc, max 30)
  * development vs. previous seasons  -> points (CompPerfEnhance, max 6)  – window: current + up to 2 previous seasons
  * quality: avg points per dive of the top 3 vs. quality reference -> points (CompPerfQualityCalc, max 5)
"""

import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Dict, List, Optional, Tuple

from app.db.connection import DatabaseConnection

logger = logging.getLogger(__name__)

NATIONAL_TEAM_MIN_PERCENT = 90.0
REGIONAL_TEAM_MIN_PERCENT = 70.0
REF_AGE_MIN, REF_AGE_MAX = 8, 19
DEVELOPMENT_MAX_SEASONS = 3          # current season + 2 previous
REQUIRE_QUAL_PISTE = False           # v2 did not filter on competitions.[qual-Piste] for the Top3 evaluation
TOP3_BY = "ref_pct"                  # "ref_pct" (v3 default, comparable across heights) | "points" (v2 behaviour)
QUALITY_METHOD = "per_result"        # "per_result" (v3 default) | "top_discipline" (v2 behaviour)
SYNCHRO_EXCLUDED_REGIONAL = ("1m synchro", "3m synchro", "platform synchro", "turm synchro")
SYNCHRO_EXCLUDED_REF = ("1m synchro", "3m synchro")   # v2 is_excluded_discipline_local (reference % / Top3)
YOUTH_CD = ("jugend c", "jugend d")


def _f(value) -> Optional[float]:
    if value in (None, "", "None", "nan"):
        return None
    try:
        return float(str(value).replace("%", "").replace(",", ".").strip())
    except ValueError:
        return None


def _norm(value) -> str:
    return str(value or "").strip().lower()


def _year_of(value) -> Optional[int]:
    if value is None:
        return None
    if hasattr(value, "year"):
        return value.year
    s = str(value)
    return int(s[:4]) if len(s) >= 4 and s[:4].isdigit() else None


# ---------------------------------------------------------------------------
# Context (all reference data loaded once per request)
# ---------------------------------------------------------------------------

@dataclass
class ScoringContext:
    competitions: Dict[str, dict]                 # name lower -> {id, name, date_year, pisteyear, qual_*}
    athletes: Dict[Tuple[str, str], dict]         # (first, last) lower -> {id, sex, vintage, category}
    agedives: Dict[Tuple[str, str, str], float]   # (sex, category, discipline) lower -> dives
    selection: List[dict]                         # selectionpoints rows (lower-cased keys)
    thresholds: Dict[Tuple[str, str], Tuple[Optional[float], Optional[float]]]  # (discipline, group) -> (national, regional)
    refpoints: Dict[Tuple[str, str], dict]        # (discipline, sex) lower -> {"8": ref, ..., "q8": quality, ...}
    foreign: set                                   # (first, last, pisteyear) lower
    agecats: List[tuple]                           # (min_age, max_age, category)
    bands: Dict[str, list] = field(default_factory=dict)  # scoretable bands by discipline name

    def category_for_age(self, age: Optional[int]) -> Optional[str]:
        if age is None:
            return None
        for lo, hi, cat in self.agecats:
            if lo <= age <= hi:
                return cat
        return None


def load_context(db: DatabaseConnection) -> ScoringContext:
    comps = {}
    for r in db.execute_query(
        'SELECT id, Name, Date, PisteYear, [qual-Regional], [qual-National], [qual-JEM], [qual-EM], [qual-WM], [qual-Piste] FROM competitions'
    ):
        comps[_norm(r.get("name"))] = {
            "id": r.get("id"),
            "name": r.get("name"),
            "date_year": _year_of(r.get("date")),
            "pisteyear": int(str(r.get("pisteyear")).strip()) if str(r.get("pisteyear") or "").strip().isdigit() else None,
            "qual_regional": bool(r.get("qual-regional")),
            "qual_national": bool(r.get("qual-national")),
            "qual_jem": bool(r.get("qual-jem")),
            "qual_em": bool(r.get("qual-em")),
            "qual_wm": bool(r.get("qual-wm")),
            "qual_piste": bool(r.get("qual-piste")),
        }

    athletes = {}
    for r in db.execute_query("SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, sex, vintage, birthdate, category FROM athletes"):
        vintage = _f(r.get("vintage"))
        if vintage is None and hasattr(r.get("birthdate"), "year"):
            vintage = float(r["birthdate"].year)
        athletes[(_norm(r.get("first_name")), _norm(r.get("last_name")))] = {
            "id": (r.get("id") or "").upper(),
            "first_name": r.get("first_name"),
            "last_name": r.get("last_name"),
            "sex": _norm(r.get("sex")),
            "vintage": int(vintage) if vintage else None,
            "category": r.get("category"),
        }

    agedives = {}
    for r in db.execute_query("SELECT Discipline, sex, category, dives FROM agedives"):
        d = _f(r.get("dives"))
        if d:
            agedives[(_norm(r.get("sex")), _norm(r.get("category")), _norm(r.get("discipline")))] = d

    selection = [
        {
            "competition": _norm(r.get("competition")),
            "year": str(r.get("year") or "").strip(),
            "discipline": _norm(r.get("discipline")),
            "sex": _norm(r.get("sex")),
            "category": _norm(r.get("category")),
            "points": _f(r.get("points")),
        }
        for r in db.execute_query("SELECT Competition, year, Discipline, sex, category, points FROM selectionpoints")
    ]

    thresholds = {}
    for r in db.execute_query(
        "SELECT first_name, last_name, CompPointsNationalTeam, CompPointsRegionalTeam FROM socadditionalvalues WHERE toolenvironment = 'kaderthresholds'"
    ):
        thresholds[(_norm(r.get("first_name")), _norm(r.get("last_name")) or "all")] = (
            _f(r.get("comppointsnationalteam")),
            _f(r.get("comppointsregionalteam")),
        )

    refpoints = {}
    for r in db.execute_query("SELECT * FROM pisterefcomppoints"):
        key = (_norm(r.get("discipline")), _norm(r.get("sex")))
        entry = {}
        for age in range(REF_AGE_MIN, REF_AGE_MAX + 1):
            entry[str(age)] = _f(r.get(str(age)))
            entry[f"q{age}"] = _f(r.get(f"quality{age}"))
        refpoints[key] = entry

    foreign = set()
    for r in db.execute_query(
        "SELECT first_name, last_name, PisteYear FROM socadditionalvalues WHERE toolenvironment = 'foreignflags' AND LOWER(quality) = 'foreign'"
    ):
        foreign.add((_norm(r.get("first_name")), _norm(r.get("last_name")), str(r.get("pisteyear") or "").strip()))

    agecats = []
    for r in db.execute_query("SELECT min_age, max_age, category FROM agecategories ORDER BY min_age"):
        try:
            agecats.append((int(r["min_age"]), int(r["max_age"]), r["category"]))
        except (TypeError, ValueError):
            pass

    bands: Dict[str, list] = {}
    for r in db.execute_query(
        "SELECT d.name, s.result_min, s.result_max, s.points FROM scoretables s JOIN pistedisciplines d ON d.id = s.discipline_id "
        "WHERE d.name IN ('CompPerfPointsCalc', 'CompPerfQualityCalc', 'CompPerfEnhance')"
    ):
        lo, hi = _f(r.get("result_min")), _f(r.get("result_max"))
        if lo is not None and hi is not None:
            bands.setdefault(r["name"], []).append((lo, hi, float(r["points"] or 0)))
    for k in bands:
        bands[k].sort()

    return ScoringContext(comps, athletes, agedives, selection, thresholds, refpoints, foreign, agecats, bands)


def band_points(bands: list, value: Optional[float]) -> Optional[float]:
    if value is None:
        return None
    for lo, hi, pts in bands:
        if lo <= value <= hi:
            return pts
    return None


# ---------------------------------------------------------------------------
# Per-result scoring
# ---------------------------------------------------------------------------

def _category_group(category: str) -> str:
    c = _norm(category)
    if c.startswith("jugend"):
        return "jugend"
    if c == "elite":
        return "elite"
    return "all"


def resolve_thresholds(ctx: ScoringContext, discipline: str, category: str, age: Optional[int]) -> Tuple[float, float]:
    d, g = _norm(discipline), _category_group(category)
    national, regional = NATIONAL_TEAM_MIN_PERCENT, REGIONAL_TEAM_MIN_PERCENT
    for key in ((d, g), (d, "all"), ("default", g), ("default", "all")):
        if key in ctx.thresholds:
            n, r = ctx.thresholds[key]
            national = n if n is not None else NATIONAL_TEAM_MIN_PERCENT
            regional = r if r is not None else REGIONAL_TEAM_MIN_PERCENT
            break
    if _norm(category) == "jugend c" and age == 13:   # last year of Jugend C
        national = 100.0
    return national, regional


def reference_value(ctx: ScoringContext, discipline: str, sex: str, age: Optional[int]) -> Optional[float]:
    if age is None or not (REF_AGE_MIN <= age <= REF_AGE_MAX):
        return None
    return (ctx.refpoints.get((_norm(discipline), _norm(sex))) or {}).get(str(age))


def quality_reference(ctx: ScoringContext, discipline: str, sex: str, age: Optional[int]) -> Optional[float]:
    if age is None or not (REF_AGE_MIN <= age <= REF_AGE_MAX):
        return None
    return (ctx.refpoints.get((_norm(discipline), _norm(sex))) or {}).get(f"q{age}")


def is_excluded_for_reference(ctx: ScoringContext, discipline: str, age: Optional[int]) -> bool:
    """v2 is_excluded_discipline_local: 1m/3m synchro do not count for Jugend C/D (category by age)."""
    cat = _norm(ctx.category_for_age(age))
    return _norm(discipline) in SYNCHRO_EXCLUDED_REF and cat in YOUTH_CD


def evaluate_result(ctx: ScoringContext, *, competition: str, first_name: str, last_name: str, discipline: str,
                    category_start: str, points: Optional[float], sex: Optional[str] = None) -> dict:
    """All derived fields for one compresults row (see module docstring)."""
    comp = ctx.competitions.get(_norm(competition), {})
    athlete = ctx.athletes.get((_norm(first_name), _norm(last_name)), {})
    sex = _norm(sex) or athlete.get("sex") or ""
    category = category_start if _norm(category_start) not in ("", "foreign", "auslaender", "ausländer") else (athlete.get("category") or category_start)
    vintage = athlete.get("vintage")
    pisteyear = comp.get("pisteyear")
    date_year = comp.get("date_year") or pisteyear
    age_piste = (pisteyear - vintage) if (pisteyear and vintage) else None
    age_cal = (date_year - vintage) if (date_year and vintage) else None
    disc = _norm(discipline)
    cat = _norm(category)

    out = {
        "competition_id": comp.get("id"),
        "pisteyear": pisteyear,
        "sex": sex or None,
        "category": category,
        "age": age_piste,
        "average_points": None,
        "jem": "no", "jem_pct": None, "em": "no", "em_pct": None, "wm": "no", "wm_pct": None,
        "nationalteam": "no", "regionalteam": "no",
        "ref_pct": None,            # PisteRefPoints{pisteyear}%
        "ref_value": None,
        "warnings": [],
    }
    if points is None:
        out["warnings"].append("no points")
        return out

    # --- average points per dive ---
    dives = ctx.agedives.get((sex, cat, disc))
    if dives:
        out["average_points"] = points / dives
    else:
        out["warnings"].append(f"no dives for {sex}/{category}/{discipline}")

    # --- JEM / EM / WM limits (selectionpoints) ---
    base = [s for s in ctx.selection if s["sex"] == sex and s["discipline"] == disc and s["category"] == cat]
    rel = base
    if base:
        by_piste = [s for s in base if pisteyear and s["year"] == str(pisteyear)]
        by_cal = [s for s in base if date_year and s["year"] == str(date_year)]
        rel = by_piste or by_cal or base
    else:
        out["warnings"].append(f"no selection limits for {sex}/{discipline}/{category}")

    def limit_for(label: str) -> Optional[float]:
        rows = [s for s in rel if s["competition"] == label]
        return rows[0]["points"] if rows and rows[0]["points"] else None

    national_thr, regional_thr = resolve_thresholds(ctx, discipline, category, age_piste)
    for label, qual in (("jem", comp.get("qual_jem")), ("em", comp.get("qual_em")), ("wm", comp.get("qual_wm"))):
        limit = limit_for(label)
        if limit:
            pct = round(points / limit * 100, 1)
            out[f"{label}_pct"] = pct
            out[label] = "yes" if qual and points >= limit else "no"

    # --- reference % (age at competition calendar year, like v2) ---
    excluded_ref = is_excluded_for_reference(ctx, discipline, age_cal)
    if cat != "elite" and not excluded_ref:
        ref = reference_value(ctx, discipline, sex, age_cal)
        if ref:
            out["ref_value"] = ref
            out["ref_pct"] = round(points / ref * 100, 1)

    # --- NationalTeam: qual-National required; Jugend C/D: % of age reference; else best % of the JEM/EM/WM limits ---
    excluded_synchro_nat = cat in YOUTH_CD and disc in ("3m synchro", "turm synchro")
    if comp.get("qual_national") and not excluded_synchro_nat:
        if cat in YOUTH_CD:
            candidates = [out["ref_pct"]]
        else:
            candidates = [out["jem_pct"], out["em_pct"], out["wm_pct"]]
        if any(p is not None and p >= national_thr for p in candidates):
            out["nationalteam"] = "yes"

    # --- RegionalTeam: qual-Regional required; % of age reference >= 70 (fallback: % of JEM limit); no synchro for C/D ---
    excluded_synchro_reg = cat in YOUTH_CD and disc in SYNCHRO_EXCLUDED_REGIONAL
    regional_pct = out["ref_pct"] if out["ref_pct"] is not None else out["jem_pct"]
    if comp.get("qual_regional") and not excluded_synchro_reg and regional_pct is not None and regional_pct >= regional_thr:
        out["regionalteam"] = "yes"

    # --- foreign athletes cannot get National; downgrade to Regional ---
    if (_norm(first_name), _norm(last_name), str(pisteyear)) in ctx.foreign and out["nationalteam"] == "yes":
        out["nationalteam"] = "no"
        if comp.get("qual_regional") and not excluded_synchro_reg:
            out["regionalteam"] = "yes"

    return out


def persist_result_evaluation(db: DatabaseConnection, result_id: int, ev: dict, timestamp: Optional[str] = None) -> None:
    """Write the derived fields of one result back to compresults (same columns as v2)."""
    ts = timestamp or datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    sets = [
        "AveragePoints = ?", "JEM = ?", "[JEM%] = ?", "EM = ?", "[EM%] = ?", "WM = ?", "[WM%] = ?",
        "NationalTeam = ?", "RegionalTeam = ?", "timestamp = ?",
    ]
    params: list = [
        None if ev["average_points"] is None else str(ev["average_points"]),
        ev["jem"], None if ev["jem_pct"] is None else str(ev["jem_pct"]),
        ev["em"], None if ev["em_pct"] is None else str(ev["em_pct"]),
        ev["wm"], None if ev["wm_pct"] is None else str(ev["wm_pct"]),
        ev["nationalteam"], ev["regionalteam"], ts,
    ]
    if ev.get("sex"):
        sets.append("sex = ?")
        params.append(ev["sex"])
    if ev.get("pisteyear") and 2024 <= ev["pisteyear"] <= 2030:
        sets.append(f"[PisteRefPoints{ev['pisteyear']}%] = ?")
        params.append(None if ev["ref_pct"] is None else str(ev["ref_pct"]))
    params.append(result_id)
    db.execute_update(f"UPDATE compresults SET {', '.join(sets)} WHERE id = ?", tuple(params))


# ---------------------------------------------------------------------------
# Per athlete & year evaluation (Top 3, competition points, development, quality)
# ---------------------------------------------------------------------------

def _load_results(db: DatabaseConnection) -> List[dict]:
    rows = db.execute_query(
        "SELECT id, first_name, last_name, Competition, Discipline, CategoryStart, PreFin, Points, AveragePoints, sex FROM compresults"
    )
    return [
        {
            "id": r["id"],
            "first_name": (r.get("first_name") or "").strip(),
            "last_name": (r.get("last_name") or "").strip(),
            "competition": r.get("competition"),
            "discipline": r.get("discipline"),
            "category": r.get("categorystart"),
            "prefin": r.get("prefin"),
            "points": _f(r.get("points")),
            "average_points": _f(r.get("averagepoints")),
            "sex": _norm(r.get("sex")),
        }
        for r in rows
    ]


def season_summary(ctx: ScoringContext, results: List[dict], year: int, top3_by: str = TOP3_BY,
                   quality_method: str = QUALITY_METHOD) -> Dict[Tuple[str, str], dict]:
    """Top 3 per athlete for one Piste year. Returns (first, last) lower -> summary dict."""
    per_athlete: Dict[Tuple[str, str], list] = {}
    for r in results:
        comp = ctx.competitions.get(_norm(r["competition"]))
        if not comp or comp.get("pisteyear") != year or r["points"] is None:
            continue
        if REQUIRE_QUAL_PISTE and not comp.get("qual_piste"):
            continue
        if _norm(r["category"]) == "elite":
            continue
        key = (_norm(r["first_name"]), _norm(r["last_name"]))
        athlete = ctx.athletes.get(key)
        if not athlete or not athlete.get("vintage"):
            continue
        sex = r["sex"] or athlete["sex"]
        age_cal = (comp.get("date_year") or year) - athlete["vintage"]
        if is_excluded_for_reference(ctx, r["discipline"], age_cal):
            continue
        ref = reference_value(ctx, r["discipline"], sex, age_cal)
        if not ref:
            continue
        pct = round(r["points"] / ref * 100, 1)
        age_piste = year - athlete["vintage"]
        avg = r["average_points"]
        if avg is None:
            dives = ctx.agedives.get((sex, _norm(r["category"]), _norm(r["discipline"])))
            avg = r["points"] / dives if dives else None
        qref = quality_reference(ctx, r["discipline"], sex, age_piste)
        per_athlete.setdefault(key, []).append({
            "result_id": r["id"],
            "competition": comp["name"],
            "competition_id": comp["id"],
            "discipline": r["discipline"],
            "category": r["category"],
            "prefin": r["prefin"],
            "points": r["points"],
            "ref_value": ref,
            "ref_pct": pct,
            "average_points": avg,
            "quality_ref": qref,
            "quality_pct": round(avg / qref * 100, 1) if (avg is not None and qref) else None,
        })

    out = {}
    for key, rows in per_athlete.items():
        if top3_by == "points":   # v2 behaviour: best three by raw points
            rows.sort(key=lambda x: (x["points"], x["ref_pct"]), reverse=True)
        else:                     # v3 default: best three by % of the age reference (comparable across heights)
            rows.sort(key=lambda x: (x["ref_pct"], x["points"]), reverse=True)
        top3 = rows[:3]
        refaverage = round(sum(x["ref_pct"] for x in top3) / len(top3), 1)
        athlete = ctx.athletes[key]
        age_piste = year - athlete["vintage"]
        if quality_method == "top_discipline":
            # v2 behaviour: mean of the average points of the top 3, compared with the quality reference of the BEST result's discipline
            avgs = [x["average_points"] for x in top3 if x["average_points"] is not None]
            mean_avg = round(sum(avgs) / len(avgs), 2) if avgs else None
            qref = quality_reference(ctx, top3[0]["discipline"], athlete["sex"], age_piste)
            quality_pct = round(mean_avg / qref * 100, 1) if (mean_avg is not None and qref) else None
        else:
            # v3 default: each of the top 3 compared with the quality reference of its OWN discipline, then averaged
            q = [x["quality_pct"] for x in top3 if x["quality_pct"] is not None]
            quality_pct = round(sum(q) / len(q), 1) if q else None
        out[key] = {
            "athlete_id": athlete["id"],
            "first_name": athlete["first_name"],
            "last_name": athlete["last_name"],
            "sex": athlete["sex"],
            "age": age_piste,
            "category": ctx.category_for_age(age_piste),
            "year": year,
            "results_count": len(rows),
            "top3": top3,
            "refaverage": refaverage,
            "competition_points": band_points(ctx.bands.get("CompPerfPointsCalc", []), refaverage),
            "quality_pct": quality_pct,
            "quality_points": band_points(ctx.bands.get("CompPerfQualityCalc", []), quality_pct),
            "all_results": rows,
        }
    return out


def evaluate_year(ctx: ScoringContext, results: List[dict], year: int, top3_by: str = TOP3_BY, quality_method: str = QUALITY_METHOD) -> List[dict]:
    """Season summary incl. development vs. the previous seasons (window DEVELOPMENT_MAX_SEASONS)."""
    current = season_summary(ctx, results, year, top3_by, quality_method)
    previous = [season_summary(ctx, results, y, top3_by, quality_method) for y in range(year - 1, year - DEVELOPMENT_MAX_SEASONS, -1)]
    rows = []
    for key, s in current.items():
        prev_vals = [p[key]["refaverage"] for p in previous if key in p]
        development = None
        if prev_vals:
            prev_avg = sum(prev_vals) / len(prev_vals)
            development = round((s["refaverage"] - prev_avg) / prev_avg * 100, 1) if prev_avg else None
        s["previous_refaverages"] = prev_vals
        s["development_pct"] = development
        s["development_points"] = band_points(ctx.bands.get("CompPerfEnhance", []), development)
        rows.append(s)
    rows.sort(key=lambda r: (-(r["refaverage"] or 0), r["last_name"].lower()))
    return rows
