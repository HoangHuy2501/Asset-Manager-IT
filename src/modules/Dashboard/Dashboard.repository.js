
const { getPool, sql } = require('../../config/connectData')
class DashboardRepositpry {
    // tổng thiết bị IT
    async GetSumDeviceIT() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                SELECT COUNT(*) AS total
                FROM dbo.eqm_bas
                WHERE equ_no LIKE '915%' OR equ_no LIKE 'IT0%'
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
    // tổng thiết bị đang hoạt động
    async GetSumDeviceITActive() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                SELECT
                    COUNT(*) AS total
                FROM dbo.eqm_bas WITH (NOLOCK)
                WHERE (
                    equ_no LIKE '915%'
                    OR equ_no LIKE 'IT0%'
                )
                AND equ_status = 13
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
    // tổng thiết bị IT phế
    async GetSumDeviceITObsoleteEquipment() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                SELECT
                    COUNT(*) AS total
                FROM dbo.eqm_bas WITH (NOLOCK)
                WHERE (
                    equ_no LIKE '915%'
                    OR equ_no LIKE 'IT0%'
                )
                AND equ_status = 17
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
    // tổng thiết bị IT chờ phế
    async GetSumDeviceITWaitObsoleteEquipment() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                SELECT
                    COUNT(*) AS total
                FROM dbo.eqm_bas WITH (NOLOCK)
                WHERE (
                    equ_no LIKE '915%'
                    OR equ_no LIKE 'IT0%'
                )
                AND equ_status = 16
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
}
module.exports = new DashboardRepositpry()