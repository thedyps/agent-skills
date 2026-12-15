-- @term is a literal fragment of the visible SQL source.
SET NOCOUNT ON;

SELECT TOP (50)
    DB_NAME() AS database_name, s.name AS schema_name, p.name AS procedure_name,
    p.modify_date, COUNT(*) OVER () AS total_matches
FROM sys.procedures AS p
JOIN sys.schemas AS s ON s.schema_id = p.schema_id
JOIN sys.sql_modules AS m ON m.object_id = p.object_id
WHERE LEN(@term) > 0 AND CHARINDEX(@term, m.definition) > 0
ORDER BY s.name, p.name;
