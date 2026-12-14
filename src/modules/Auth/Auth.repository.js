const db = require('../../config/connectData');
const { sql } = db;

async function request(userNo) {
    const pool = await db.getPool();
    return pool.request().input('user_no', sql.VarChar(20), userNo);
}

exports.create = async (userNo, pass) => {
    const query = await request(userNo);
    const result = await query.input('pass', sql.VarChar(255), pass).query(`
        DECLARE @created TABLE (user_no varchar(20), active tinyint);
        INSERT INTO dbo.asm_users (user_no, pass, active)
        OUTPUT inserted.user_no, inserted.active INTO @created
        SELECT emp_no, @pass, 1 FROM dbo.bas_emp WHERE emp_no = @user_no;
        SELECT user_no, active FROM @created;
    `);
    return result.recordset[0];
};
// kiểm tra mã đó đã được đăng ký tài khoản chưa
exports.credentials = async userNo => {
    const query = await request(userNo);
    const result = await query.query(`
        SELECT user_no FROM dbo.asm_users WHERE user_no = @user_no
    `);
    return result.recordset[0];
}
// thông tin nhân viên để đăng ký tài khoản
exports.getEmployee = async userNo => {
    const query = await request(userNo);
    const result = await query.query(`
        SELECT b.emp_no AS user_no, b.emp_name, b.dept_no, d.dept_name,
               CASE WHEN u.user_no IS NULL THEN 0 ELSE 1 END AS registered
        FROM dbo.bas_emp b
        JOIN dbo.bas_dept d ON d.dept_no = b.dept_no
        LEFT JOIN dbo.asm_users u ON u.user_no = b.emp_no
        WHERE b.emp_no = @user_no
    `);
    return result.recordset[0];
};

// danh sách nhân viên đã đăng ký tài khoản
exports.listRegisteredEmployees = async () => {
    const pool = await db.getPool();
    const result = await pool.request().query(`
        select u.user_no,u.active,u.updated_at, e.emp_name, e.dept_no, d.dept_name
        from dbo.asm_users u
        join dbo.bas_emp e on e.emp_no = u.user_no
        join dbo.bas_dept d on d.dept_no = e.dept_no
        `);
    return result.recordset;
}
exports.credentials = async userNo => {
    const query = await request(userNo);
    const result = await query.query(`
        SELECT u.user_no, u.pass, e.dept_no, CONVERT(varchar(40), u.updated_at, 127) AS version
        FROM dbo.asm_users u JOIN dbo.bas_emp e ON e.emp_no = u.user_no
        WHERE u.user_no = @user_no AND u.active = 1
    `);
    return result.recordset[0];
};

async function session(userNo, version) {
    return (await request(userNo)).input('version', sql.VarChar(40), version);
}

exports.isActive = async (userNo, version) => {
    const query = await session(userNo, version);
    const result = await query.query(`
        SELECT 1 AS valid FROM dbo.asm_users
        WHERE user_no = @user_no AND active = 1
          AND CONVERT(varchar(40), updated_at, 127) = @version
    `);
    return result.recordset.length > 0;
};

exports.isIT = async userNo => {
    const query = await request(userNo);
    const result = await query.query(`
        SELECT 1 AS allowed FROM dbo.bas_emp
        WHERE emp_no = @user_no AND dept_no = 'DO0005'
    `);
    return result.recordset.length > 0;
};

exports.profile = async userNo => {
    const query = await request(userNo);
    const { recordset } = await query.query(`
        SELECT e.emp_no AS user_no, e.emp_name, e.dept_no, d.dept_name, m.module_name
        FROM dbo.bas_emp e
        LEFT JOIN dbo.bas_dept d ON d.dept_no = e.dept_no
        LEFT JOIN dbo.asm_group_permis_module g ON g.dept_no = e.dept_no
        LEFT JOIN dbo.asm_permis_module m ON m.module_no = g.module_no
        WHERE e.emp_no = @user_no
        ORDER BY m.sort_order, m.module_no
    `);
    if (!recordset.length) return null;
    const { user_no, emp_name, dept_no, dept_name } = recordset[0];
    const permissions = [...new Set(recordset.map(row => row.module_name?.trim()).filter(Boolean))];
    return { user_no, emp_name, dept_no, dept_name, permissions };
};

// The existing updated_at trigger advances the account version for all sessions.
exports.revoke = async (userNo, version) => {
    const query = await session(userNo, version);
    await query.query(`
        UPDATE dbo.asm_users SET updated_at = SYSDATETIMEOFFSET()
        WHERE user_no = @user_no AND CONVERT(varchar(40), updated_at, 127) = @version
    `);
};
