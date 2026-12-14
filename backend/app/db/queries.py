"""Database query functions - reuse logic from v2."""

from app.db.connection import DatabaseConnection
from typing import List, Dict, Any, Optional


class AthleteQueries:
    """Queries for athlete data (from v2)."""

    @staticmethod
    def get_all_athletes(db: DatabaseConnection) -> List[Dict]:
        """Get all athletes."""
        query = "SELECT id, full_name, sex, vintage, category, club FROM athletes ORDER BY full_name"
        return db.execute_query(query)

    @staticmethod
    def get_athlete(db: DatabaseConnection, athlete_id: int) -> Optional[Dict]:
        """Get single athlete by ID."""
        query = "SELECT * FROM athletes WHERE id = %s"
        results = db.execute_query(query, (athlete_id,))
        return results[0] if results else None

    @staticmethod
    def get_athletes_by_club(db: DatabaseConnection, club_id: int) -> List[Dict]:
        """Get athletes from a specific club."""
        query = "SELECT * FROM athletes WHERE club = %s ORDER BY full_name"
        return db.execute_query(query, (club_id,))


class CompetitionQueries:
    """Queries for competition data (from v2)."""

    @staticmethod
    def get_all_competitions(db: DatabaseConnection) -> List[Dict]:
        """Get all competitions."""
        query = "SELECT id, name, year, location, start_date FROM competitions ORDER BY start_date DESC"
        return db.execute_query(query)

    @staticmethod
    def get_competition(db: DatabaseConnection, comp_id: int) -> Optional[Dict]:
        """Get single competition by ID."""
        query = "SELECT * FROM competitions WHERE id = %s"
        results = db.execute_query(query, (comp_id,))
        return results[0] if results else None


class PisteQueries:
    """Queries for Piste evaluation data (from v2)."""

    @staticmethod
    def get_piste_results(db: DatabaseConnection) -> List[Dict]:
        """Get all Piste results."""
        query = """
            SELECT pr.*, a.full_name, c.name as competition_name
            FROM pisteresults pr
            JOIN athletes a ON pr.athlete_id = a.id
            JOIN competitions c ON pr.competition_id = c.id
            ORDER BY pr.created_at DESC
        """
        return db.execute_query(query)

    @staticmethod
    def get_piste_results_by_competition(db: DatabaseConnection, comp_id: int) -> List[Dict]:
        """Get Piste results for a specific competition."""
        query = """
            SELECT pr.*, a.full_name
            FROM pisteresults pr
            JOIN athletes a ON pr.athlete_id = a.id
            WHERE pr.competition_id = %s
            ORDER BY pr.created_at DESC
        """
        return db.execute_query(query, (comp_id,))

    @staticmethod
    def get_piste_ref_comp_results(db: DatabaseConnection) -> List[Dict]:
        """Get Piste reference competition results (qualification benchmarks)."""
        query = "SELECT * FROM pisterefcompresults ORDER BY category, discipline"
        return db.execute_query(query)

    @staticmethod
    def get_piste_ref_min_points(db: DatabaseConnection) -> List[Dict]:
        """Get Piste minimum points required."""
        query = "SELECT * FROM pisterefminpoints ORDER BY category"
        return db.execute_query(query)


class CompetitionResultsQueries:
    """Queries for general competition results (from v2)."""

    @staticmethod
    def get_comp_results_by_competition(db: DatabaseConnection, comp_id: int) -> List[Dict]:
        """Get all results for a competition."""
        query = """
            SELECT cr.*, a.full_name, a.category
            FROM compresults cr
            JOIN athletes a ON cr.athlete_id = a.id
            WHERE cr.competition_id = %s
            ORDER BY cr.created_at DESC
        """
        return db.execute_query(query, (comp_id,))

    @staticmethod
    def get_comp_results_by_athlete(db: DatabaseConnection, athlete_id: int) -> List[Dict]:
        """Get all competition results for an athlete."""
        query = """
            SELECT cr.*, c.name as competition_name
            FROM compresults cr
            JOIN competitions c ON cr.competition_id = c.id
            WHERE cr.athlete_id = %s
            ORDER BY cr.created_at DESC
        """
        return db.execute_query(query, (athlete_id,))


class ReferenceDataQueries:
    """Queries for reference tables (from v2)."""

    @staticmethod
    def get_age_categories(db: DatabaseConnection) -> List[Dict]:
        """Get age categories."""
        query = "SELECT * FROM agecategories ORDER BY min_age"
        return db.execute_query(query)

    @staticmethod
    def get_disciplines(db: DatabaseConnection) -> List[Dict]:
        """Get diving disciplines."""
        query = "SELECT * FROM pistedisciplines ORDER BY name"
        return db.execute_query(query)

    @staticmethod
    def get_score_tables(db: DatabaseConnection) -> List[Dict]:
        """Get score conversion tables."""
        query = "SELECT * FROM scoretables ORDER BY category"
        return db.execute_query(query)
