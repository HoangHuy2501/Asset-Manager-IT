const { getPool, sql } = require('../../config/connectData')

class DepartmentRepository {
    // danh sách bộ phận
    async GetListDepartment() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                select dept_no, dept_name from bas_dept where act_sw=1 and parent_no <> '0'
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
}
module.exports = new DepartmentRepository()