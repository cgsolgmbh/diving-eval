-- =============================================================================
-- Diving Evaluation v3 – contact data (e-mail, phone) for athletes
-- The v2 table dbo.athletes has no contact columns and stays untouched.
-- Non-athletes keep email/phone in dbo.people. Run as DB admin (Entra). Idempotent.
-- =============================================================================
IF OBJECT_ID('dbo.athlete_contacts', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.athlete_contacts (
        athlete_id  UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_athlete_contacts PRIMARY KEY,   -- dbo.athletes.id
        email       NVARCHAR(255)    NULL,
        phone       NVARCHAR(50)     NULL,
        updated_at  DATETIME2(0)     NOT NULL CONSTRAINT DF_athlete_contacts_updated DEFAULT SYSUTCDATETIME()
    );
END;

SELECT COUNT(*) AS athlete_contacts_rows FROM dbo.athlete_contacts;
