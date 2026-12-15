-- @term is a literal procedure name or fragment, including any underscores.
SET NOCOUNT ON;

SELECT TOP (50)
    DB_NAME() AS database_name, s.name AS schema_name, p.name AS procedure_name,
    p.type_desc, p.modify_date, COUNT(*) OVER () AS total_matches
FROM sys.procedures AS p
JOIN sys.schemas AS s ON s.schema_id = p.schema_id
WHERE LEN(@term) > 0 AND CHARINDEX(@term, p.name) > 0
ORDER BY CASE WHEN p.name = @term THEN 0 ELSE 1 END, p.name, s.name;
