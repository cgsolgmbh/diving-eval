-- Diving Evaluation v3 – judges may hold several diploma levels (stored as "; "-separated list)
-- Widen dbo.judges.judge_level from NVARCHAR(50) to NVARCHAR(500). Idempotent, no data loss.
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('dbo.judges') AND name = 'judge_level' AND max_length < 1000)
    ALTER TABLE dbo.judges ALTER COLUMN judge_level NVARCHAR(500) NULL;
SELECT name, max_length FROM sys.columns WHERE object_id = OBJECT_ID('dbo.judges') AND name = 'judge_level';
