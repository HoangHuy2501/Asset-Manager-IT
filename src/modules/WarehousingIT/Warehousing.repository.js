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
                    WHERE equ_status = 12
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
    // Lấy lịch sử kho kèm tên thiết bị, người thực hiện và phòng ban.
    async ListWarehouseLogs({ start, end, offset, size }) {
        const pool = await getPool();
        const request = pool.request()
            .input('offset', sql.BigInt, offset)
            .input('size', sql.Int, size);
        const filters = [];
        if (start) {
            request.input('start', sql.DateTimeOffset(3), start);
            filters.push('created_at >= @start');
        }
        if (end) {
            request.input('endExclusive', sql.DateTimeOffset(3), end);
            filters.push('created_at < @endExclusive');
        }
        const where = filters.length ? 'WHERE ' + filters.join(' AND ') : '';
        const { recordsets } = await request.query(`
            SELECT COUNT_BIG(*) AS totalItems
            FROM dbo.asm_log_warehouseIT ${where};

            WITH page_ids AS (
                SELECT id, created_at
                FROM dbo.asm_log_warehouseIT
                ${where}
                ORDER BY created_at DESC, id DESC
                OFFSET @offset ROWS FETCH NEXT @size ROWS ONLY
            )
            SELECT l.created_at, l.[status], eq.equ_name AS device_name,
                   l.device_no, emp.emp_name AS user_name, d.dept_name, l.rem
            FROM page_ids AS p
            JOIN dbo.asm_log_warehouseIT AS l ON l.id = p.id
            LEFT JOIN dbo.eqm_bas AS eq ON eq.equ_no = l.device_no
            LEFT JOIN dbo.bas_emp AS emp ON emp.emp_no = l.user_no
            LEFT JOIN dbo.bas_dept AS d ON d.dept_no = l.dept_no
            ORDER BY p.created_at DESC, p.id DESC;
        `);
        return { data: recordsets[1], totalItems: Number(recordsets[0][0].totalItems) };
    }
    // lấy dữ liệu xu hướng cập nhật theo tháng 
    async ReissuanceTrendByMonth() {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT  MONTH(m.date_month) AS [month], YEAR(m.date_month) AS [year], COUNT(l.id) AS total
            FROM (VALUES (5),(4),(3),(2),(1),(0)) v(n)
            CROSS APPLY (
                SELECT DATEADD(MONTH, -v.n, GETDATE()) AS date_month
            ) m
            LEFT JOIN asm_log_warehouseIT l
                ON MONTH(l.created_at) = MONTH(m.date_month)
                AND YEAR(l.created_at) = YEAR(m.date_month)
                AND l.status IN ('stock_out', 't8_out')
            GROUP BY m.date_month
            ORDER BY m.date_month;
        `);
        return result.recordset;
    }
    // đếm số lượng đã phân bổ
    async CountAllocate() {
        const pool = await getPool();
        const result = await pool.request().query(`
            select count(*) as allocate from asm_log_warehouseIT where status in ('stock_out','t8_out')
        `);
        return result.recordset;
    }
    // Bàn giao thiết bị và ghi lịch sử xuất kho trong cùng giao dịch.
    async StockOutDevice({ equNo, recipientNo, deptNo, actor }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('equ_no', sql.VarChar(sql.MAX), equNo)
            .input('recipient_no', sql.VarChar(20), recipientNo)
            .input('dept_no', sql.VarChar(20), deptNo)
            .input('actor', sql.VarChar(20), actor)
            .query(`
                SET XACT_ABORT ON;

                BEGIN TRY
                    BEGIN TRANSACTION;

                    IF NOT EXISTS (
                        SELECT 1
                        FROM dbo.bas_emp AS emp
                        INNER JOIN dbo.bas_dept AS dept ON dept.dept_no = emp.dept_no
                        WHERE emp.emp_no = @recipient_no AND emp.dept_no = @dept_no
                    )
                        THROW 51146, 'Recipient does not belong to the selected department', 1;

                    UPDATE dbo.eqm_bas
                    SET equ_status = 13,
                        dept_no = @dept_no,
                        emp_no = @recipient_no,
                        modify_user = @actor,
                        modify_date = SYSDATETIME()
                    WHERE equ_no = @equ_no
                      AND equ_status = 12
                      AND LEFT(equ_no, 3) IN ('915', 'IT0');

                    IF @@ROWCOUNT = 0
                    BEGIN
                        IF EXISTS (SELECT 1 FROM dbo.eqm_bas WHERE equ_no = @equ_no)
                            THROW 51145, 'Equipment is not available for stock-out', 1;
                        THROW 51144, 'Equipment not found', 1;
                    END;

                    INSERT INTO dbo.asm_log_warehouseIT (device_no, user_no, dept_no, [status])
                    SELECT equ_no, @actor, @dept_no, 'stock_out'
                    FROM dbo.eqm_bas
                    WHERE equ_no = @equ_no;

                    DECLARE @log_id int = CONVERT(int, SCOPE_IDENTITY());
                    COMMIT TRANSACTION;

                    SELECT @equ_no AS equ_no, 13 AS equ_status, @recipient_no AS user_no,
                           @dept_no AS dept_no, @log_id AS log_id;
                END TRY
                BEGIN CATCH
                    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH;
            `);
        return result.recordset[0];
    }
}
module.exports = new WarehouseingITRepository()
