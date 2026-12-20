-- =============================================================================
-- Diving Evaluation v3 – Piste year status (open / closed)
-- Run as DB admin (Entra). Additive, idempotent.
-- A closed Piste year is frozen: no result/Sporttest/input changes, no recalculation,
-- and the SOC / Top3 pages show the snapshot written at closing time
-- (socadditionalvalues + pisterefcompresults, i.e. the same tables v2 uses).
-- =============================================================================
IF OBJECT_ID('dbo.piste_years', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.piste_years (
        year        INT            NOT NULL CONSTRAINT PK_piste_years PRIMARY KEY,
        status      NVARCHAR(10)   NOT NULL CONSTRAINT DF_piste_years_status DEFAULT 'open',   -- 'open' | 'closed'
        closed_at   DATETIME2(0)   NULL,
        closed_by   NVARCHAR(255)  NULL,
        note        NVARCHAR(MAX)  NULL,
        CONSTRAINT CK_piste_years_status CHECK (status IN ('open', 'closed'))
    );
END;

-- Historic years evaluated with the v2 tool are closed from the start
IF NOT EXISTS (SELECT 1 FROM dbo.piste_years WHERE year = 2024)
    INSERT INTO dbo.piste_years (year, status, closed_at, closed_by, note) VALUES (2024, 'closed', SYSUTCDATETIME(), 'migration', 'evaluated with v2');
IF NOT EXISTS (SELECT 1 FROM dbo.piste_years WHERE year = 2025)
    INSERT INTO dbo.piste_years (year, status, closed_at, closed_by, note) VALUES (2025, 'closed', SYSUTCDATETIME(), 'migration', 'evaluated with v2');
IF NOT EXISTS (SELECT 1 FROM dbo.piste_years WHERE year = 2026)
    INSERT INTO dbo.piste_years (year, status, closed_at, closed_by, note) VALUES (2026, 'closed', SYSUTCDATETIME(), 'migration', 'evaluated with v2');

SELECT * FROM dbo.piste_years ORDER BY year;
