const { getPool, sql } = require('../../config/connectData')

class WarehouseingITRepository {
    // lấy danh sách thiết bị ở trạng thái 12 và của IT(915, IT0)
    async ListDeviceIT() {
        const pool = await getPool();
        const result = await pool.request()
            .query(`
                select equ_no, equ_name, equ_spec, equ_desc, equ_type, equ_status,
                    equ_addr, dept_no, pic_no, su_no, made_com, pur_date, use_date,
                    modify_date, modify_user, rem 
                from eqm_bas 
                where left(equ_no,3) in ('915','IT0') and equ_status=12 ORDER BY equ_no ASC;
            `);
        return result.recordset[0];
    }
}
module.exports = new WarehouseingITRepository()