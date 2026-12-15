-- Resolve the schema and object in the database selected by sqlcmd.
SET NOCOUNT ON;

DECLARE @id int = (
    SELECT p.object_id
    FROM sys.procedures AS p
    JOIN sys.schemas AS s ON s.schema_id = p.schema_id
    WHERE s.name = @schema AND p.name = @name
);
IF @id IS NULL
BEGIN
    RAISERROR(N'Procedure not found or not visible in this database and schema.', 16, 1);
    RETURN;
END;

SELECT DB_NAME() AS database_name, OBJECT_SCHEMA_NAME(@id) AS schema_name,
       p.name AS procedure_name, p.type_desc, p.modify_date,
       OBJECTPROPERTY(@id, 'IsEncrypted') AS is_encrypted,
       CASE WHEN OBJECT_DEFINITION(@id) IS NULL THEN 0 ELSE 1 END AS source_visible
FROM sys.procedures AS p
WHERE p.object_id = @id;

SELECT a.parameter_id, a.name AS parameter_name,
       SCHEMA_NAME(t.schema_id) AS type_schema, t.name AS type_name,
       a.max_length AS max_length_bytes, a.precision, a.scale, a.is_output, a.is_readonly
FROM sys.parameters AS a
LEFT JOIN sys.types AS t ON t.user_type_id = a.user_type_id
WHERE a.object_id = @id AND a.parameter_id > 0
ORDER BY a.parameter_id;

-- This describes the first possible result only. Never call the target procedure.
BEGIN TRY
    SELECT column_ordinal, name AS column_name, system_type_name,
           is_nullable, error_type_desc, error_message
    FROM sys.dm_exec_describe_first_result_set_for_object(@id, 0)
    WHERE is_hidden = 0 OR error_number IS NOT NULL
    ORDER BY column_ordinal;
END TRY
BEGIN CATCH
    SELECT ERROR_NUMBER() AS describe_error, ERROR_MESSAGE() AS error_message;
END CATCH;
