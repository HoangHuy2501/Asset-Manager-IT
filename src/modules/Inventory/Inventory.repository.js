
const { getPool, sql } = require('../../config/connectData')
class InventoryRepository {
    // danh sách kiểm kê hàng tồn kho
    async GetListInventory(dept_no, month, year) {
        try {
            const pool = await getPool();
            const result = await pool.request()
                .input('dept_no', sql.VarChar, dept_no)
                .input('month', sql.Int, month)
                .input('year', sql.Int, year)
                .query(`
                DECLARE @CurrentDate DATE = GETDATE();
                DECLARE @CheckDate DATE = ISNULL(DATEFROMPARTS(@year, @month, 1), DATEFROMPARTS(YEAR(@CurrentDate), MONTH(@CurrentDate), 1));
                DECLARE @EndDate DATE = DATEADD(MONTH, 1, @CheckDate);
                ;WITH LatestSheet AS (
                    SELECT id,dept_no,sheet_no,sheet_date,
                        ROW_NUMBER() OVER (PARTITION BY dept_no ORDER BY sheet_date DESC, id DESC) AS rn
                    FROM oa_goods_pur_req1
                    WHERE dept_no = @dept_no AND sheet_date < @EndDate
                ),
                LatestByDept AS (
                    SELECT *
                    FROM LatestSheet
                    WHERE rn = 1
                )
                SELECT
                    a.dept_no, a.sheet_no,b.fee_no,b.def02,b.req_date,b.def05 AS device_no,b.rem,
                    CONVERT(VARCHAR(10), a.sheet_date, 111) AS sheet_date,i.inventory_no,
                    i.sheet_sta AS inventory_sheet_sta,
                    CASE WHEN a.sheet_date >= @CheckDate AND a.sheet_date < @EndDate THEN 'yes' -- đã có ở T8
                        WHEN i.dept_no IS NULL THEN 'not_create' --chưa tạo phiếu
                        when i.sheet_sta=4 then i.status -- phiếu tháng này đã kiểm thành công
                        when i.sheet_sta=3 then 'confirm' -- bộ phận kiểm kê đã xác nhận
                        when i.sheet_sta=2 then inf.status_it -- IT đã xác nhận
                        when i.sheet_sta=1 then 'checking' -- IT đang check
                        else 'check_inventory' end  AS inventory_status
                FROM LatestByDept a
                LEFT JOIN oa_goods_pur_req2 b ON a.sheet_no = b.sheet_no
                    AND LEFT(b.fee_no, 3) IN ('915', 'IT0')
                LEFT JOIN asm_inventory i ON i.dept_no = a.dept_no AND i.[month] = MONTH(@CheckDate) AND i.[year] = YEAR(@CheckDate)
                left join asm_inventory_fail inf on inf.inventory_no= i.inventory_no
                `)
            return result.recordset;
        } catch (error) {
            throw error
        }
    }
    async CreateInventory({ userNo, deptNo, totalDevice, notes }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('user_no', sql.VarChar(20), userNo)
            .input('dept_no', sql.VarChar(20), deptNo)
            .input('total_device', sql.Int, totalDevice)
            .input('notes', sql.NVarChar(sql.MAX), notes)
            .query(`
                DECLARE @CurrentDate date = GETDATE();

                INSERT INTO dbo.asm_inventory (user_no, dept_no, [month], [year], total_device, notes)
                VALUES (@user_no, @dept_no, MONTH(@CurrentDate), YEAR(@CurrentDate), @total_device, @notes);

                SELECT CAST(SCOPE_IDENTITY() AS int) AS inventory_no;
            `);

        return result.recordset[0];
    }
    // lấy danh sách thiết bị
    async GetListInventoryDevice(search) {
        const pool = await getPool();
        const result = await pool.request()
            .input('search', sql.NVarChar(4000), search)
            .query(`
                SELECT TOP (100) equ_no, equ_name
                FROM eqm_bas
                WHERE LEFT(equ_no, 3) IN ('915', 'IT0') and equ_status in (13,12) and act_sw=1
                  AND (@search IS NULL
                       OR CHARINDEX(@search, equ_no) > 0
                       OR CHARINDEX(@search, equ_name) > 0)
                ORDER BY equ_no, equ_name;
            `);
        return result.recordset;
    }
    async CloseInventory({ inventoryNo, userNo, deptNo, rows }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('inventory_no', sql.Int, inventoryNo)
            .input('user_no', sql.VarChar(20), userNo)
            .input('dept_no', sql.VarChar(20), deptNo)
            .input('failures', sql.NVarChar(sql.MAX), rows.length ? JSON.stringify(rows) : null)
            .query(`
                SET XACT_ABORT ON;
                DECLARE @month tinyint, @year smallint, @updated_at datetimeoffset(3);
                BEGIN TRY
                    BEGIN TRANSACTION;

                    UPDATE dbo.asm_inventory
                    SET sheet_sta = 1,
                        @updated_at = updated_at = SYSDATETIMEOFFSET(),
                        @month = [month],
                        @year = [year]
                    WHERE inventory_no = @inventory_no
                      AND user_no = @user_no
                      AND dept_no = @dept_no
                      AND sheet_sta = 0;

                    IF @@ROWCOUNT = 0
                    BEGIN
                        IF EXISTS (
                            SELECT 1 FROM dbo.asm_inventory
                            WHERE inventory_no = @inventory_no
                              AND user_no = @user_no AND dept_no = @dept_no
                        )
                            THROW 51102, 'Inventory is not open', 1;
                        THROW 51101, 'Inventory is unavailable to this user', 1;
                    END;

                    IF @failures IS NOT NULL
                    BEGIN
                        INSERT INTO dbo.asm_inventory_fail (inventory_no, id_device, dept_receive, [status], notes)
                        SELECT @inventory_no, id_device, dept_receive, [status], notes
                        FROM OPENJSON(@failures) WITH (
                            id_device nvarchar(30),
                            dept_receive nvarchar(30),
                            [status] varchar(10),
                            notes nvarchar(max)
                        );
                    END;

                    COMMIT TRANSACTION;
                    SELECT @month AS [month], @year AS [year], @updated_at AS updated_at;
                END TRY
                BEGIN CATCH
                    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH;
            `);
        return result.recordset[0];
    }
    async GetPendingITInventory() {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT i.inventory_no, i.dept_no, d.dept_name, e.emp_name, i.[month], i.[year],
                   CASE WHEN EXISTS (
                       SELECT 1 FROM dbo.asm_inventory_fail AS f
                       WHERE f.inventory_no = i.inventory_no
                       AND LEFT(f.id_device, 3) IN ('915', 'IT0')
                   ) THEN 'fail' ELSE 'pass' END AS [status]
            FROM dbo.asm_inventory AS i
            LEFT JOIN dbo.bas_dept AS d ON d.dept_no = i.dept_no
            LEFT JOIN dbo.bas_emp AS e ON e.emp_no = i.user_no
            WHERE i.sheet_sta = 1
            ORDER BY i.inventory_no DESC;
        `);
        return result.recordset;
    }

    async GetPendingITInventoryDetails(inventoryNo) {
        const pool = await getPool();
        const result = await pool.request()
            .input('inventory_no', sql.Int, inventoryNo)
            .query(`
                SELECT f.id, f.id_device, f.dept_receive, f.[status], f.notes,
                       f.status_it, f.created_at, f.updated_at
                FROM dbo.asm_inventory AS i
                LEFT JOIN dbo.asm_inventory_fail AS f
                    ON f.inventory_no = i.inventory_no
                    AND LEFT(f.id_device, 3) IN ('915', 'IT0')
                WHERE i.inventory_no = @inventory_no AND i.sheet_sta = 1
                ORDER BY f.id;
            `);
        return result.recordset;
    }
    async CountPendingITInventory() {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT COUNT(*) AS total
            FROM dbo.asm_inventory
            WHERE sheet_sta = 1;
        `);
        return result.recordset[0].total;
    }
    async UpdateITFailureDevice({ id, userNo, def03, deptNo, linkDesc, itNote }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('failure_id', sql.Int, id)
            .input('user_no', sql.VarChar(20), userNo)
            .input('def03', sql.NVarChar(sql.MAX), def03)
            .input('dept_no', sql.VarChar(20), deptNo)
            .input('link_desc', sql.NVarChar(sql.MAX), linkDesc)
            .input('it_note', sql.NVarChar(sql.MAX), itNote)
            .query(`
                SET XACT_ABORT ON;
                DECLARE @equ_no varchar(30);
                DECLARE @now datetimeoffset(3) = SYSDATETIMEOFFSET();

                BEGIN TRY
                    BEGIN TRANSACTION;

                    UPDATE f
                    SET @equ_no = f.id_device,
                        f.status_it = 'pass',
                        f.it_checked_by = @user_no,
                        f.it_checked_at = @now,
                        f.it_notes = COALESCE(@it_note, f.it_notes),
                        f.updated_at = @now
                    FROM dbo.asm_inventory_fail AS f
                    INNER JOIN dbo.asm_inventory AS i WITH (HOLDLOCK)
                        ON i.inventory_no = f.inventory_no
                    WHERE f.id = @failure_id
                      AND f.status_it = 'not_check'
                      AND i.sheet_sta = 1;

                    IF @@ROWCOUNT = 0
                    BEGIN
                        IF EXISTS (SELECT 1 FROM dbo.asm_inventory_fail WHERE id = @failure_id)
                            THROW 51112, 'Inventory failure is not pending', 1;
                        THROW 51111, 'Inventory failure not found', 1;
                    END;

                    UPDATE dbo.eqm_bas
                    SET def03 = @def03,
                        dept_no = @dept_no,
                        link_desc = @link_desc,
                        modify_user = @user_no,
                        modify_date = @now
                    WHERE equ_no = @equ_no;

                    DECLARE @device_rows int = @@ROWCOUNT;
                    IF @device_rows = 0
                        THROW 51113, 'Equipment not found', 1;
                    IF @device_rows <> 1
                        THROW 51114, 'Equipment code is not unique', 1;

                    COMMIT TRANSACTION;
                    SELECT @failure_id AS id, @equ_no AS equ_no, 'pass' AS status_it;
                END TRY
                BEGIN CATCH
                    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH;
            `);
        return result.recordset[0];
    }
    // Chốt toàn bộ phiếu ở bước IT, giữ nguyên status_it của từng thiết bị.
    async CompleteITInventory(inventoryNo) {
        const pool = await getPool();
        const result = await pool.request()
            .input('inventory_no', sql.Int, inventoryNo)
            .query(`
                SET XACT_ABORT ON;
                DECLARE @updated_at datetimeoffset(3) = SYSDATETIMEOFFSET();
                BEGIN TRY
                    BEGIN TRANSACTION;

                    UPDATE dbo.asm_inventory
                    SET sheet_sta = 2, updated_at = @updated_at
                    WHERE inventory_no = @inventory_no AND sheet_sta = 1;

                    IF @@ROWCOUNT = 0
                    BEGIN
                        IF EXISTS (SELECT 1 FROM dbo.asm_inventory WHERE inventory_no = @inventory_no)
                            THROW 51122, 'Inventory is not pending IT confirmation', 1;
                        THROW 51121, 'Inventory not found', 1;
                    END;

                    SELECT i.inventory_no, i.dept_no, d.dept_name, i.user_no, e.emp_name,
                           i.[month], i.[year], @updated_at AS updated_at
                    FROM dbo.asm_inventory AS i
                    LEFT JOIN dbo.bas_dept AS d ON d.dept_no = i.dept_no
                    LEFT JOIN dbo.bas_emp AS e ON e.emp_no = i.user_no
                    WHERE i.inventory_no = @inventory_no;

                    SELECT f.id, f.id_device, RTRIM(f.[status]) AS [status], RTRIM(f.status_it) AS status_it
                    FROM dbo.asm_inventory_fail AS f
                    WHERE f.inventory_no = @inventory_no
                      AND LEFT(f.id_device, 3) IN ('915', 'IT0')
                    ORDER BY f.id;

                    COMMIT TRANSACTION;
                END TRY
                BEGIN CATCH
                    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH;
            `);
        return { inventory: result.recordsets[0][0], devices: result.recordsets[1] };
    }
    // kiểm tra bộ phận có trùng với phiếu kiểm kê hay không
    async CheckInventoryDept({ userNo, inventoryNo, deptNo }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('user_no', sql.VarChar, userNo)
            .input('inventory_no', sql.Int, inventoryNo)
            .input('dept_no', sql.VarChar, deptNo)
            .query(`
                SELECT 1
                FROM dbo.asm_inventory AS i
                WHERE i.inventory_no = @inventory_no AND i.dept_no = @dept_no and user_no = @user_no;
            `);
        return result.recordset[0];
    }
    // Chuyển phiếu sang bước 3 và xóa các dòng thiếu hoặc thừa của chính phiếu trong cùng giao dịch.
    async ConfirmDeptInventorySheet_sta3({ userNo, inventoryNo, deptNo }) {
        const pool = await getPool();
        const result = await pool.request()
            .input('inventory_no', sql.Int, inventoryNo)
            .input('user_no', sql.VarChar(20), userNo)
            .input('dept_no', sql.VarChar(20), deptNo)
            .query(`
                SET XACT_ABORT ON;
                DECLARE @month tinyint, @year smallint, @updated_at datetimeoffset(3);
                DECLARE @updated int;

                BEGIN TRY
                    BEGIN TRANSACTION;

                    UPDATE dbo.asm_inventory
                    SET sheet_sta = 3,
                        @updated_at = updated_at = SYSDATETIMEOFFSET(),
                        @month = [month],
                        @year = [year]
                    WHERE inventory_no = @inventory_no
                      AND user_no = @user_no
                      AND dept_no = @dept_no
                      AND sheet_sta = 2;

                    SET @updated = @@ROWCOUNT;

                    IF @updated = 1
                    BEGIN
                        DELETE FROM dbo.asm_inventory_fail
                        WHERE inventory_no = @inventory_no;
                    END;

                    COMMIT TRANSACTION;

                    SELECT @month AS [month], @year AS [year], @updated_at AS updated_at
                    WHERE @updated = 1;
                END TRY
                BEGIN CATCH
                    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                    THROW;
                END CATCH;
            `);
        return result.recordset[0];
    }
    // Lấy toàn bộ dòng thiếu hoặc thừa của phiếu ở bước 2 thuộc phòng ban được phép xem.
    async GetPendingDepartmentInventory(inventoryNo, deptNo) {
        const pool = await getPool();
        const result = await pool.request()
            .input('inventory_no', sql.Int, inventoryNo)
            .input('dept_no', sql.VarChar(20), deptNo)
            .query(`
                SELECT f.id, f.inventory_no, f.id_device, f.dept_receive, f.[status],
                       f.status_it, f.it_checked_by, f.it_checked_at, f.notes,
                       f.it_notes, f.created_at, f.updated_at
                FROM dbo.asm_inventory_fail AS f
                INNER JOIN dbo.asm_inventory AS i ON i.inventory_no = f.inventory_no
                WHERE i.sheet_sta = 2
                  AND i.inventory_no = @inventory_no
                  AND i.dept_no = @dept_no
                  AND LEFT(f.id_device, 3) IN ('915', 'IT0')
                ORDER BY f.id;
            `);
        return result.recordset;
    }
    // Lấy toàn bộ phiếu ở bước 3, ưu tiên phiếu mới cập nhật.
    async GetDepartmentConfirmedInventory() {
        const pool = await getPool();
        const result = await pool.request().query(`
                SELECT i.inventory_no, d.dept_name, i.user_no, e.emp_name,
                       i.[month], i.[year], i.total_device, recount.total_device_recount,
                       i.notes, i.updated_at
                FROM dbo.asm_inventory AS i
                LEFT JOIN dbo.bas_dept AS d ON d.dept_no = i.dept_no
                LEFT JOIN dbo.bas_emp AS e ON e.emp_no = i.user_no
                CROSS APPLY (
                    SELECT COUNT(*) AS total_device_recount
                    FROM dbo.eqm_bas AS e
                    WHERE e.dept_no = i.dept_no
                      AND LEFT(e.equ_no, 3) IN ('915', 'IT0') and e.equ_status in (13,12) and act_sw=1
                ) AS recount
                WHERE i.sheet_sta = 3
                ORDER BY i.updated_at DESC, i.inventory_no DESC;
            `);
        return result.recordset;
    }
    // Chuyển phiếu chờ kế toán sang hoàn thành và lấy dữ liệu gửi WeCom.
    async ConfirmAccountingInventory(inventoryNo) {
        const pool = await getPool();
        const result = await pool.request()
            .input('inventory_no', sql.Int, inventoryNo)
            .query(`
                SET XACT_ABORT ON;
                DECLARE @dept_no varchar(20), @month tinyint, @year smallint;
                DECLARE @updated_at datetimeoffset(3);

                UPDATE dbo.asm_inventory
                SET sheet_sta = 4,
                    [status] = 'pass',
                    @updated_at = updated_at = SYSDATETIMEOFFSET(),
                    @dept_no = dept_no,
                    @month = [month],
                    @year = [year]
                WHERE inventory_no = @inventory_no AND sheet_sta = 3;

                IF @@ROWCOUNT = 0
                BEGIN
                    IF EXISTS (SELECT 1 FROM dbo.asm_inventory WHERE inventory_no = @inventory_no)
                        THROW 51132, 'Inventory is not awaiting accounting', 1;
                    THROW 51131, 'Inventory not found', 1;
                END;

                SELECT @dept_no AS dept_no, @month AS [month], @year AS [year],
                       @updated_at AS updated_at,
                       (SELECT dept_name FROM dbo.bas_dept WHERE dept_no = @dept_no) AS dept_name;
            `);
        return result.recordset[0];
    }
    // Tạo một bản ghi phân công và trả dữ liệu vừa ghi.
    async CreateDepartmentAssignment(userNo, deptNo) {
        const pool = await getPool();
        const result = await pool.request()
            .input('user_no', sql.VarChar(20), userNo)
            .input('dept_no', sql.VarChar(20), deptNo)
            .query(`
                INSERT INTO dbo.asm_dept_inventory (user_no, dept_no)
                OUTPUT inserted.id, inserted.user_no, inserted.dept_no, inserted.created_at
                VALUES (@user_no, @dept_no);
            `);
        return result.recordset[0];
    }

    // Xóa đúng bản ghi có ID được yêu cầu.
    async DeleteDepartmentAssignment(id) {
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.Int, id)
            .query(`
                DELETE FROM dbo.asm_dept_inventory WHERE id = @id;
                SELECT @@ROWCOUNT AS deleted;
            `);
        return result.recordset[0].deleted === 1;
    }

    // Lấy toàn bộ phòng ban kiểm kê đã gán cho tài khoản.
    async ListDepartmentAssignments(userNo) {
        const pool = await getPool();
        const result = await pool.request()
            .input('user_no', sql.VarChar(20), userNo)
            .query(`
                SELECT a.id, a.user_no, a.dept_no, d.dept_name, a.created_at
                FROM dbo.asm_dept_inventory AS a
                INNER JOIN dbo.bas_dept AS d ON d.dept_no = a.dept_no
                WHERE a.user_no = @user_no
                ORDER BY a.id;
            `);
        return result.recordset;
    }
}
module.exports = new InventoryRepository();
