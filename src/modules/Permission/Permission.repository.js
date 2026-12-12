const db = require('../../config/connectData');
const { sql } = db;

exports.list = async () => {
    const pool = await db.getPool();
    const result = await pool.request().query(`
        SELECT d.dept_no, d.dept_name,
               COALESCE(g.permission_count, 0) AS permission_count,
               COALESCE(a.user_count, 0) AS user_count
        FROM dbo.bas_dept d
        LEFT JOIN (
            SELECT dept_no, COUNT(*) AS permission_count
            FROM dbo.asm_group_permis_module GROUP BY dept_no
        ) g ON g.dept_no = d.dept_no
        LEFT JOIN (
            SELECT e.dept_no, COUNT(*) AS user_count
            FROM dbo.asm_users u JOIN dbo.bas_emp e ON e.emp_no = u.user_no
            GROUP BY e.dept_no
        ) a ON a.dept_no = d.dept_no
        WHERE d.act_sw = 1 AND d.parent_no <> '0'
        ORDER BY d.dept_no
    `);
    return result.recordset;
};

async function request(dept) {
    return (await db.getPool()).request().input('dept', sql.VarChar(20), dept);
}

exports.details = async dept => {
    const query = await request(dept);
    const { recordset } = await query.query(`
        SELECT d.dept_no, d.dept_name, m.module_name,
               CASE WHEN g.module_no IS NULL THEN 0 ELSE 1 END AS [status]
        FROM dbo.bas_dept d
        LEFT JOIN dbo.asm_permis_module m ON 1 = 1
        LEFT JOIN dbo.asm_group_permis_module g
            ON g.dept_no = d.dept_no AND g.module_no = m.module_no
        WHERE d.dept_no = @dept AND d.act_sw = 1 AND d.parent_no <> '0'
        ORDER BY m.sort_order, m.module_no
    `);
    if (!recordset.length) return null;
    return recordset.filter(row => row.module_name !== null);
};

// Lock the department before changing its grants. Preserve IDs of unchanged grants.
exports.replace = async (dept, keys) => {
    const query = await request(dept);
    const params = keys.map((key, i) => {
        query.input('key' + i, sql.NVarChar(100), key);
        return '@key' + i;
    });
    query.input('expected', sql.Int, keys.length);
    const selection = keys.length ? `
        INSERT INTO @desired (module_no)
        SELECT module_no FROM dbo.asm_permis_module WITH (HOLDLOCK)
        WHERE module_name COLLATE Latin1_General_100_BIN2 IN (${params.join(', ')});
    ` : '';
    const { recordset } = await query.query(`
        SET XACT_ABORT ON;
        BEGIN TRY
            BEGIN TRANSACTION;
            IF NOT EXISTS (
                SELECT 1 FROM dbo.bas_dept WITH (UPDLOCK, HOLDLOCK)
                WHERE dept_no = @dept AND act_sw = 1 AND parent_no <> '0'
            )
                THROW 51001, 'Unknown department', 1;

            DECLARE @desired TABLE (module_no int PRIMARY KEY);
            ${selection}
            IF (SELECT COUNT(*) FROM @desired) <> @expected
                THROW 51002, 'Unknown module', 1;

            DELETE g FROM dbo.asm_group_permis_module g
            WHERE g.dept_no = @dept AND NOT EXISTS (
                SELECT 1 FROM @desired x WHERE x.module_no = g.module_no
            );

            INSERT INTO dbo.asm_group_permis_module (dept_no, module_no)
            SELECT @dept, x.module_no FROM @desired x
            WHERE NOT EXISTS (
                SELECT 1 FROM dbo.asm_group_permis_module g
                WHERE g.dept_no = @dept AND g.module_no = x.module_no
            );
            COMMIT TRANSACTION;
            SELECT @dept AS dept_no, @expected AS permission_count;
        END TRY
        BEGIN CATCH
            IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
            THROW;
        END CATCH
    `);
    return recordset[0];
};
