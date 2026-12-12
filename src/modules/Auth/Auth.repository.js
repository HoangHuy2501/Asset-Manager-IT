const { sql, getPool } = require('../../config/connectData');

async function request(userNo) {
    const pool = await getPool();
    return pool.request().input('user_no', sql.VarChar(20), userNo);
}

exports.create = async (userNo, hash) => {
    const query = await request(userNo);
    const result = await query.input('hash', sql.VarChar(255), hash).query(`
        DECLARE @created TABLE (user_no varchar(20), active tinyint);
        INSERT INTO dbo.asm_users (user_no, pass, active)
        OUTPUT inserted.user_no, inserted.active INTO @created
        SELECT emp_no, @hash, 1 FROM dbo.bas_emp WHERE emp_no = @user_no;
        SELECT user_no, active FROM @created;
    `);
    return result.recordset[0];
};

exports.credentials = async userNo => {
    const query = await request(userNo);
    const result = await query.query(`
        SELECT user_no, pass, CONVERT(varchar(40), updated_at, 127) AS version
        FROM dbo.asm_users WHERE user_no = @user_no AND active = 1
    `);
    return result.recordset[0];
};

async function session(userNo, version) {
    return (await request(userNo)).input('version', sql.VarChar(40), version);
}

exports.profile = async (userNo, version) => {
    const query = await session(userNo, version);
    const result = await query.query(`
        SELECT u.user_no, e.dept_no, d.dept_name, e.emp_name
        FROM dbo.asm_users u
        JOIN dbo.bas_emp e ON e.emp_no = u.user_no
        LEFT JOIN dbo.bas_dept d ON d.dept_no = e.dept_no
        WHERE u.user_no = @user_no AND u.active = 1
          AND CONVERT(varchar(40), u.updated_at, 127) = @version
    `);
    return result.recordset[0];
};

// The existing updated_at trigger advances the account version for all sessions.
exports.revoke = async (userNo, version) => {
    const query = await session(userNo, version);
    await query.query(`
        UPDATE dbo.asm_users SET updated_at = SYSDATETIMEOFFSET()
        WHERE user_no = @user_no AND CONVERT(varchar(40), updated_at, 127) = @version
    `);
};
