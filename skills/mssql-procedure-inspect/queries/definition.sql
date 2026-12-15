-- Use --full for the nvarchar(max) source text.
SET NOCOUNT ON;

SELECT OBJECT_DEFINITION(p.object_id) AS procedure_definition
FROM sys.procedures AS p
JOIN sys.schemas AS s ON s.schema_id = p.schema_id
WHERE s.name = @schema AND p.name = @name;
