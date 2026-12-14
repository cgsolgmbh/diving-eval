import unittest
from unittest.mock import MagicMock, patch

import pandas as pd

import app


class CompetitionQualificationTests(unittest.TestCase):
    def setUp(self):
        self.competitions = [
            {"Name": "Both", "PisteYear": "2027", "qual-National": True, "qual-Regional": True},
            {"Name": "Regional", "PisteYear": "2027", "qual-National": False, "qual-Regional": True},
            {"Name": "National", "PisteYear": "2027", "qual-National": True, "qual-Regional": False},
            {"Name": "Missing", "PisteYear": "2027", "qual-National": None, "qual-Regional": None},
            {"Name": "Previous", "PisteYear": "2026", "qual-National": True, "qual-Regional": True},
        ]
        self.selection = [{
            "Competition": "JEM", "year": "2027", "sex": "male",
            "Discipline": "1m", "category": "Jugend B", "points": 100,
        }]
        self.results = [
            {
                "id": index, "first_name": name, "last_name": "Test",
                "Competition": name, "sex": "male", "Discipline": "1m",
                "CategoryStart": "Jugend B", "Points": points, "timestamp": None,
                "NationalTeam": "yes", "RegionalTeam": "yes",
            }
            for index, (name, points) in enumerate(
                [("Both", 100), ("Regional", 100), ("National", 100),
                 ("Missing", 100), ("Both", 60), ("Previous", 100)],
                start=1,
            )
        ]

    @patch.object(app, "_resolve_compresult_thresholds", return_value=(90, 70))
    @patch.object(app, "_resolve_jugend_c_reference_row", return_value=pd.DataFrame())
    def test_initial_flags_respect_qualification_and_points(self, _reference, _thresholds):
        competitions = pd.DataFrame(self.competitions)
        selection = pd.DataFrame(self.selection)
        for competition, points, expected in [
            ("Both", 100, ("yes", "yes")),
            ("Regional", 100, ("no", "yes")),
            ("National", 100, ("yes", "no")),
            ("Missing", 100, ("no", "no")),
            ("Both", 75, ("no", "yes")),
            ("Both", 60, ("no", "no")),
        ]:
            with self.subTest(competition=competition, points=points):
                flags = app.compute_compresult_team_flags(
                    competition_name=competition, sex="male", discipline="1m",
                    category_start="Jugend B", points=points,
                    competitions_df=competitions, selectionpoints_df=selection,
                )
                self.assertEqual((flags["NationalTeam"], flags["RegionalTeam"]), expected)

    def test_recalculation_modes_respect_current_qualification(self):
        tables = {
            "selectionpoints": self.selection,
            "competitions": self.competitions,
            "agedives": [],
            "athletes": [],
            "compresults": self.results,
        }
        expected = {
            1: ("yes", "yes"), 2: ("no", "yes"), 3: ("yes", "no"),
            4: ("no", "no"), 5: ("no", "no"), 6: ("yes", "yes"),
        }
        for button in [
            "🔄 Alle Wettkampfbewertungen berechnen",
            "🔄 Nur PisteYear 2027 neu berechnen",
            "🔄 Nur neue Einträge berechnen",
        ]:
            with self.subTest(button=button):
                tables["compresults"] = [
                    {**row, "timestamp": None if "neue Einträge" in button else "2026-12-01"}
                    for row in self.results
                ]
                ui = MagicMock()
                ui.selectbox.return_value = "2027"
                ui.button.side_effect = lambda label: label == button
                with (
                    patch.object(app, "st", ui),
                    patch.object(app, "fetch_all_rows", side_effect=lambda table, **kwargs: tables[table]),
                    patch.object(app, "load_athleteforeignstatus_map", return_value={}),
                    patch.object(app, "load_kader_threshold_rules", return_value={}),
                    patch.object(app, "_resolve_compresult_thresholds", return_value=(90, 70)),
                    patch.object(app, "_resolve_jugend_c_reference_row", return_value=pd.DataFrame()),
                    patch.object(app.db, "table_update") as update,
                ):
                    app.bewertung_wettkampf()
                actual = {
                    call.kwargs["id"]: (call.args[1]["NationalTeam"], call.args[1]["RegionalTeam"])
                    for call in update.call_args_list if "NationalTeam" in call.args[1]
                }
                expected_ids = set(expected) - ({6} if "PisteYear" in button else set())
                self.assertEqual(actual, {key: expected[key] for key in expected_ids})

    def test_foreign_downgrade_does_not_bypass_regional_qualification(self):
        ui = MagicMock()
        ui.selectbox.return_value = "2027"
        ui.button.side_effect = lambda label: label == "🔄 Nur PisteYear 2027 neu berechnen"
        tables = {
            "selectionpoints": self.selection, "competitions": self.competitions,
            "agedives": [], "athletes": [], "compresults": [self.results[2]],
        }
        with (
            patch.object(app, "st", ui),
            patch.object(app, "fetch_all_rows", side_effect=lambda table, **kwargs: tables[table]),
            patch.object(app, "load_athleteforeignstatus_map", return_value={("national", "test", "2027"): True}),
            patch.object(app, "load_kader_threshold_rules", return_value={}),
            patch.object(app, "_resolve_compresult_thresholds", return_value=(90, 70)),
            patch.object(app, "_resolve_jugend_c_reference_row", return_value=pd.DataFrame()),
            patch.object(app.db, "table_update") as update,
        ):
            app.bewertung_wettkampf()
        self.assertEqual(update.call_args.args[1]["NationalTeam"], "no")
        self.assertEqual(update.call_args.args[1]["RegionalTeam"], "no")


if __name__ == "__main__":
    unittest.main()
