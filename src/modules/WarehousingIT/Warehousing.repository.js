const { getPool, sql } = require('../../config/connectData')
const pagination = require('../../utils/Pagination');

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
        return result.recordset;
    }
    // đếm các thiết bị trạng thái 12, nhập hôm nay và xuất hôm nay
    async DashboardWarehouseCount() {
        const pool = await getPool();
        const result = await pool.request()
            .query(`
                DECLARE @Today DATE = CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), '+07:00') AS DATE);
                DECLARE @StartOfToday DATETIMEOFFSET(3) = TODATETIMEOFFSET(CAST(@Today AS DATETIME2(3)), '+07:00');
                DECLARE @StartOfTomorrow DATETIMEOFFSET(3) = DATEADD(DAY, 1, @StartOfToday);
                SELECT warehouse.total_in_stock,  logs.total_stock_in,   logs.total_stock_out
                FROM (
                    SELECT COUNT(*) AS total_in_stock
                    FROM dbo.eqm_bas
                    WHERE equ_status = 12 and left(equ_no,3) in ('915','IT0')
                ) AS warehouse
                CROSS JOIN (
                    SELECT
                        COUNT(CASE WHEN [status] = 'stock_in' THEN 1 END) AS total_stock_in,
                        COUNT(CASE WHEN [status] IN ('stock_out', 't8_out') THEN 1 END) AS total_stock_out
                    FROM dbo.asm_log_warehouseIT
                    WHERE created_at >= @StartOfToday AND created_at < @StartOfTomorrow
                ) AS logs;
            `);
        return result.recordset[0];
    }
    // Lấy đủ danh sách thiết bị trạng thái 13 theo mã IT.
    async ListStockInDevices() {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT equ_no, equ_name
            FROM dbo.eqm_bas
            WHERE LEFT(equ_no, 3) IN ('915', 'IT0') AND equ_status = 13
            ORDER BY equ_no ASC;
        `);
        return result.recordset;
    }

    // Đổi trạng thái thiết bị và ghi lượt nhập kho trong cùng giao dịch.
    async StockInDevice({ equNo, userNo, rem }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('equ_no', sql.VarChar(sql.MAX), equNo)
            .input('user_no', sql.VarChar(20), userNo)
            .input('rem', sql.NVarChar(sql.MAX), rem)
            .query(`
                SET XACT_ABORT ON;
                BEGIN TRY
                    BEGIN TRANSACTION;

                    UPDATE dbo.eqm_bas
                    SET equ_status = 12
                    WHERE equ_no = @equ_no
                      AND LEFT(equ_no, 3) IN ('915', 'IT0')
                      AND equ_status = 13;

                    IF @@ROWCOUNT = 0
                    BEGIN
                        IF EXISTS (SELECT 1 FROM dbo.eqm_bas WHERE equ_no = @equ_no)
                            THROW 51142, 'Equipment is not available for stock-in', 1;
                        THROW 51141, 'Equipment not found', 1;
                    END;

                    INSERT INTO dbo.asm_log_warehouseIT (device_no, user_no, dept_no, rem, [status])
                    SELECT equ_no, @user_no, dept_no, @rem, 'stock_in'
                    FROM dbo.eqm_bas
                    WHERE equ_no = @equ_no AND dept_no IS NOT NULL;

                    IF @@ROWCOUNT = 0
                        THROW 51143, 'Equipment department is missing', 1;

                    DECLARE @log_id int = CONVERT(int, SCOPE_IDENTITY());
                    COMMIT TRANSACTION;

                    SELECT @equ_no AS equ_no, 12 AS equ_status, @log_id AS log_id;
                END TRY
                BEGIN CATCH
                    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH;
            `);
        return result.recordset[0];
    }
    // Phân trang lịch sử giao dịch từ mới đến cũ, dùng ID để phân định khi trùng thời gian.
    async HistoryStockDevice(page, pageSize) {
        return pagination({
            query: `
                SELECT id, device_no, user_no, dept_no, rem, [status], created_at
                FROM dbo.asm_log_warehouseIT
            `,
            page,
            pageSize,
            orderBy: 'created_at DESC, id DESC'
        });
    }
}
module.exports = new WarehouseingITRepository()