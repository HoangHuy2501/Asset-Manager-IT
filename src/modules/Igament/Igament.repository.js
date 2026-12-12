const { getPool, sql } = require('../../config/connectData')

class IgamentRepository {
    // đếm riêng từng loại model IW200 và IW300
    async MachinesModel() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                SELECT
                    CASE
                        WHEN equ_spec LIKE '%IW200%' THEN 'IW200'
                        WHEN equ_spec LIKE '%IW300%' THEN 'IW300'
                    END AS Model,
                    COUNT(*) AS NumberActive
                FROM dbo.eqm_bas WITH (NOLOCK)
                WHERE (
                        equ_no LIKE '915%'
                        OR equ_no LIKE 'IT0%'
                    )
                AND (
                        equ_spec LIKE '%IW200%'
                        OR equ_spec LIKE '%IW300%'
                    )
                AND equ_status = 13
                GROUP BY
                    CASE
                        WHEN equ_spec LIKE '%IW200%' THEN 'IW200'
                        WHEN equ_spec LIKE '%IW300%' THEN 'IW300'
                    END;
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
    // đếm riêng từng loại máy phế
    async MachinesModelScrap() {
        try {
            const pool = await getPool();
            const result = await pool.request().query(`
                SELECT
                    CASE
                        WHEN equ_spec LIKE '%IW200%' THEN 'IW200'
                        WHEN equ_spec LIKE '%IW300%' THEN 'IW300'
                    END AS Machine_Type,
                    COUNT(*) AS Total_Disposed
                FROM dbo.eqm_bas WITH (NOLOCK)
                WHERE
                    (equ_no LIKE '915%' OR equ_no LIKE 'IT0%')
                    AND (equ_spec LIKE '%IW200%' OR equ_spec LIKE '%IW300%')
                    AND equ_status = 17
                GROUP BY
                    CASE
                        WHEN equ_spec LIKE '%IW200%' THEN 'IW200'
                        WHEN equ_spec LIKE '%IW300%' THEN 'IW300'
                    END;
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
}
module.exports = new IgamentRepository()