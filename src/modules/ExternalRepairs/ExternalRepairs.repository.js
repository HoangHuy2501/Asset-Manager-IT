const { getPool, sql } = require('../../config/connectData')

class ExternalRepairsRepository {
    // đếm số đơn xin ra cổng
    async CountGatePass() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                select count(*) as CountGatePass FROM dbo.oa_goods_out_req1 WITH (NOLOCK)
                WHERE dept_no = 'DO0005'
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
    // đếm số đơn sửa chữa
    async CountRepairRequestForm() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                    select count(*) as CountRepairRequestForm 
                    from eqm_repair1 R 
                    INNER JOIN dbo.eqm_repair2 D WITH (NOLOCK)
                    ON R.sheet_no = D.sheet_no
                    WHERE R.sheet_date >= '20260101' AND R.sheet_date < '20270101'  
                            AND (D.equ_no LIKE '915%' OR D.equ_no LIKE 'IT00%') 
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
}
module.exports = new ExternalRepairsRepository()