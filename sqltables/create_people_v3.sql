-- =============================================================================
-- Diving Evaluation v3 – People / Roles / Judges
-- Run ONCE as a database admin (e.g. Azure Portal > SQL database > Query editor).
-- The backend user `appsvc_user` is db_datareader + db_datawriter and therefore
-- automatically gets read/write access to these tables. No further grants needed.
--
-- Design:
--   * Athletes stay in dbo.athletes (live data for the v2 tool – untouched).
--   * dbo.people        = every NON-athlete person (one row per person, no duplicate names)
--   * dbo.people_roles  = extra roles per person (Judge, Coach, Chef of Sport, President, Club Contact)
--                         person_id refers EITHER to dbo.athletes.id OR to dbo.people.id
--                         -> an athlete can also be a judge; a coach can be judge AND president
--                         (therefore no foreign key – the backend keeps the rows consistent)
--   * dbo.judges        = judge-specific data (diploma level, active/inactive, last course)
--   * dbo.judge_evaluations = evaluations at competitions (date, competition, % achieved)
-- All statements are idempotent (IF NOT EXISTS) – safe to re-run.
-- =============================================================================

IF OBJECT_ID('dbo.people', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.people (
        id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_people PRIMARY KEY CONSTRAINT DF_people_id DEFAULT NEWID(),
        first_name  NVARCHAR(100)  NOT NULL,
        last_name   NVARCHAR(100)  NOT NULL,
        sex         NVARCHAR(10)   NULL,          -- 'male' / 'female' (same convention as dbo.athletes)
        birthdate   DATE           NULL,
        email       NVARCHAR(255)  NULL,
        phone       NVARCHAR(50)   NULL,
        club        NVARCHAR(100)  NULL,          -- dbo.team.ShortName (e.g. 'SKT')
        active      BIT            NOT NULL CONSTRAINT DF_people_active DEFAULT 1,
        notes       NVARCHAR(MAX)  NULL,
        created_at  DATETIME2(0)   NOT NULL CONSTRAINT DF_people_created DEFAULT SYSUTCDATETIME(),
        updated_at  DATETIME2(0)   NOT NULL CONSTRAINT DF_people_updated DEFAULT SYSUTCDATETIME()
    );
END;

-- No duplicate persons: first + last name must be unique
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_people_name' AND object_id = OBJECT_ID('dbo.people'))
    CREATE UNIQUE INDEX UX_people_name ON dbo.people (last_name, first_name);

IF OBJECT_ID('dbo.people_roles', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.people_roles (
        person_id   UNIQUEIDENTIFIER NOT NULL,    -- dbo.athletes.id OR dbo.people.id (no FK on purpose)
        role        NVARCHAR(50)     NOT NULL,    -- 'Judge', 'Coach', 'Chef of Sport', 'President', 'Club Contact'
        created_at  DATETIME2(0)     NOT NULL CONSTRAINT DF_people_roles_created DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_people_roles PRIMARY KEY (person_id, role),
        CONSTRAINT CK_people_roles_role CHECK (role IN ('Judge', 'Coach', 'Chef of Sport', 'President', 'Club Contact'))
    );
END;

IF OBJECT_ID('dbo.judges', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.judges (
        person_id        UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_judges PRIMARY KEY,   -- dbo.athletes.id OR dbo.people.id
        judge_level      NVARCHAR(50)   NULL,     -- diploma level (free text for now, e.g. 'Regional', 'National', 'FINA')
        status           NVARCHAR(20)   NOT NULL CONSTRAINT DF_judges_status DEFAULT 'active',   -- 'active' / 'inactive'
        last_course_date DATE           NULL,     -- refresher course/test is required every 2 years
        notes            NVARCHAR(MAX)  NULL,
        updated_at       DATETIME2(0)   NOT NULL CONSTRAINT DF_judges_updated DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_judges_status CHECK (status IN ('active', 'inactive'))
    );
END;

IF OBJECT_ID('dbo.judge_evaluations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.judge_evaluations (
        id               INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_judge_evaluations PRIMARY KEY,
        person_id        UNIQUEIDENTIFIER NOT NULL,   -- dbo.athletes.id OR dbo.people.id (no FK on purpose)
        evaluation_date  DATE           NOT NULL,
        competition      NVARCHAR(255)  NULL,     -- competition name (free text)
        competition_id   INT            NULL,     -- optional link to dbo.competitions.id
        percent_achieved DECIMAL(5,2)   NULL,     -- % achieved (0–100); pass threshold to be defined later
        passed           BIT            NULL,     -- to be filled once the threshold rules are defined
        notes            NVARCHAR(MAX)  NULL,
        created_at       DATETIME2(0)   NOT NULL CONSTRAINT DF_judge_evaluations_created DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_judge_evaluations_percent CHECK (percent_achieved IS NULL OR (percent_achieved >= 0 AND percent_achieved <= 100))
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_judge_evaluations_person' AND object_id = OBJECT_ID('dbo.judge_evaluations'))
    CREATE INDEX IX_judge_evaluations_person ON dbo.judge_evaluations (person_id, evaluation_date DESC);

-- Verify
SELECT t.name AS table_name, COUNT(c.column_id) AS columns
FROM sys.tables t JOIN sys.columns c ON c.object_id = t.object_id
WHERE t.name IN ('people', 'people_roles', 'judges', 'judge_evaluations')
GROUP BY t.name ORDER BY t.name;
