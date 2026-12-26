const InventoryRepository = require('./Inventory.repository');
const PermissionRepository = require('../Permission/Permission.repository');
const AuthRepository = require('../Auth/Auth.repository');
const notifyInventoryClosed = require('./Inventory.wecom.hook');
const ApiError = require('../../utils/ApiError');

// Kiểm tra phòng ban chính hoặc phòng ban được phân công kiểm kê.
async function resolveInventoryDepartment(userNo, employee, requestedDept, allowIT = false) {
    const primaryDept = employee?.dept_no?.trim();
    if (requestedDept === undefined) {
        if (!primaryDept) throw ApiError.Forbidden('Tài khoản chưa có phòng ban chính');
        return primaryDept;
    }
    if (typeof requestedDept !== 'string' || !requestedDept.trim() || requestedDept.trim().length > 20) {
        throw ApiError.BadRequest('dept_no không hợp lệ');
    }

    const deptNo = requestedDept.trim().toUpperCase();
    if (deptNo === primaryDept?.toUpperCase()) return primaryDept;
    if (allowIT && primaryDept?.toUpperCase() === 'DO0005') return requestedDept.trim();

    const { assignments } = await PermissionRepository.ListDepartmentAssignments(userNo);
    const assignment = assignments.find(row => row.dept_no.trim().toUpperCase() === deptNo);
    if (!assignment) throw ApiError.Forbidden('Bạn không được phân công kiểm kê phòng ban này');
    return assignment.dept_no.trim();
}

// Xác định phòng ban từ phiếu và kiểm tra quyền người tạo khi thực hiện ghi.
async function getInventoryDepartment(inventoryNo, owner) {
    const inventory = await InventoryRepository.GetInventoryDepartment(inventoryNo, owner);
    if (!inventory) {
        if (owner !== undefined) throw ApiError.Forbidden('Bạn không có quyền xử lý phiếu kiểm kê này');
        throw ApiError.NotFound('Không tìm thấy phiếu kiểm kê');
    }
    return inventory;
}

// Lấy danh sách thiết bị của phòng ban được phép kiểm kê.
exports.GetListInventory = async (userNo, query) => {
    const { dept_no, month, year } = query;
    const employee = await AuthRepository.getEmployee(userNo);
    const deptNo = await resolveInventoryDepartment(userNo, employee, dept_no, true);
    return InventoryRepository.GetListInventory(deptNo, month, year);
};

// Tạo phiếu cho phòng ban chính hoặc phòng ban được phân công.
exports.CreateInventory = async (userNo, body) => {
    const { total_device, notes = null, dept_no } = body ?? {};
    if (!Number.isInteger(total_device) || total_device < 0 || total_device > 2147483647) {
        throw ApiError.BadRequest('Tổng thiết bị phải là số nguyên từ 0 đến 2147483647');
    }

    if (notes !== null && typeof notes !== 'string') {
        throw ApiError.BadRequest('Ghi chú phải là chuỗi');
    }

    const employee = await AuthRepository.getEmployee(userNo);
    const deptNo = await resolveInventoryDepartment(userNo, employee, dept_no);

    try {
        return await InventoryRepository.CreateInventory({
            userNo, deptNo, totalDevice: total_device, notes
        });
    } catch (error) {
        if (error.number === 2601 || error.number === 2627) {
            throw ApiError.Conflict('Phòng ban đã có phiếu kiểm kê trong kỳ này');
        }
        throw error;
    }
};

exports.GetListInventoryDevice = search => {
    if (search !== undefined && (typeof search !== 'string' || search.length > 4000)) {
        throw ApiError.BadRequest('search phải là chuỗi tối đa 4000 ký tự');
    }

    return InventoryRepository.GetListInventoryDevice(search?.trim() || null);
};

exports.CloseInventory = async (userNo, inventoryNumber, body) => {
    const inventoryNo = Number(inventoryNumber);
    if (!/^\d+$/.test(inventoryNumber) || inventoryNo < 1 || inventoryNo > 2147483647) {
        throw ApiError.BadRequest('inventory_no không hợp lệ');
    }

    const { result, failures = [] } = body ?? {};
    if (!['pass', 'fail'].includes(result) || !Array.isArray(failures) ||
        (result === 'pass' && failures.length > 0) || (result === 'fail' && failures.length === 0)) {
        throw ApiError.BadRequest('Kết quả fail phải có dòng lỗi. Kết quả pass phải có danh sách lỗi rỗng');
    }

    const devices = new Set();
    const rows = failures.map(row => {
        const { id_device, dept_receive = null, status, notes = null } = row ?? {};
        if (!isValidCode(id_device) || !['lack', 'surplus'].includes(status) ||
            (dept_receive !== null && (status !== 'surplus' || !isValidCode(dept_receive))) ||
            (notes !== null && typeof notes !== 'string')) {
            throw ApiError.BadRequest('Dòng lỗi thiết bị không hợp lệ');
        }

        const device = id_device.trim();
        const key = device.toUpperCase();
        if (devices.has(key)) throw ApiError.BadRequest('Danh sách lỗi có mã thiết bị trùng');
        devices.add(key);
        return { id_device: device, dept_receive: dept_receive?.trim() ?? null, status, notes };
    });

    const employee = await AuthRepository.getEmployee(userNo);
    const inventory = await getInventoryDepartment(inventoryNo, userNo);
    const deptNo = await resolveInventoryDepartment(userNo, employee, inventory.dept_no);

    let closed;
    try {
        closed = await InventoryRepository.CloseInventory({ inventoryNo, userNo, deptNo, rows });
    } catch (error) {
        if (error.number === 51101) throw ApiError.Forbidden('Bạn không có quyền chốt phiếu kiểm kê này');
        if (error.number === 51102) throw ApiError.Conflict('Chỉ được chốt phiếu kiểm kê khi sheet_sta = 0');
        if (error.number === 2601 || error.number === 2627) throw ApiError.Conflict('Mã thiết bị bị trùng trong phiếu kiểm kê');
        throw error;
    }

    const summary = { inventory_no: inventoryNo, sheet_sta: 1, result, fail_count: rows.length };
    const { month, year, updated_at } = closed;
    const employeeName = employee?.emp_name?.trim() || userNo;
    const wecomNotified = await notifyInventoryClosed({
        ...summary,
        month,
        year,
        updated_at,
        dept_name: inventory.dept_name?.trim() || deptNo,
        emp_name: employeeName,
        performer_name: employeeName,
        lack_count: rows.filter(row => row.status === 'lack').length,
        surplus_count: rows.filter(row => row.status === 'surplus').length
    });
    return { ...summary, wecom_notified: wecomNotified };
};

function isValidCode(value) {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 30;
}

async function requireIT(userNo) {
    if (!await AuthRepository.isIT(userNo)) {
        throw ApiError.Forbidden('Chỉ bộ phận IT (DO0005) được xử lý phiếu chờ IT xác nhận');
    }
}

exports.GetPendingITInventory = async userNo => {
    await requireIT(userNo);
    return InventoryRepository.GetPendingITInventory();
};

exports.GetPendingITInventoryDetails = async (userNo, inventoryNumber) => {
    await requireIT(userNo);
    const inventoryNo = Number(inventoryNumber);
    if (!/^\d+$/.test(inventoryNumber) || inventoryNo < 1 || inventoryNo > 2147483647) {
        throw ApiError.BadRequest('inventory_no không hợp lệ');
    }

    const rows = await InventoryRepository.GetPendingITInventoryDetails(inventoryNo);
    if (rows.length === 0) throw ApiError.NotFound('Không tìm thấy phiếu chờ IT xác nhận');
    if (rows[0].id_device === null) return [];

    return rows.map(row => {
        const { dept_receive, ...device } = row;
        return device.status === 'surplus' ? { ...device, dept_receive } : device;
    });
};

exports.CountPendingITInventory = async userNo => {
    await requireIT(userNo);
    return InventoryRepository.CountPendingITInventory();
};

exports.UpdateITFailureDevice = async (userNo, failureId, body) => {
    await requireIT(userNo);
    const id = Number(failureId);
    if (!/^\d+$/.test(failureId) || id < 1 || id > 2147483647) {
        throw ApiError.BadRequest('ID dòng kiểm kê không hợp lệ');
    }

    const { def03, dept_no, link_desc, it_note = null } = body ?? {};
    if (typeof def03 !== 'string' ||
        typeof dept_no !== 'string' || !dept_no.trim() || dept_no.trim().length > 20 ||
        typeof link_desc !== 'string') {
        throw ApiError.BadRequest('Cần gửi def03, dept_no và link_desc dưới dạng chuỗi hợp lệ');
    }

    if (it_note !== null && typeof it_note !== 'string') {
        throw ApiError.BadRequest('it_note phải là chuỗi hoặc null');
    }

    try {
        return await InventoryRepository.UpdateITFailureDevice({
            id, userNo, def03, deptNo: dept_no.trim(), linkDesc: link_desc, itNote: it_note
        });
    } catch (error) {
        if (error.number === 51111) throw ApiError.NotFound('Không tìm thấy dòng kiểm kê');
        if (error.number === 51112) throw ApiError.Conflict('Dòng kiểm kê đã xử lý hoặc phiếu không còn chờ IT');
        if (error.number === 51113) throw ApiError.NotFound('Không tìm thấy thiết bị của dòng kiểm kê');
        if (error.number === 51114) throw ApiError.Conflict('Mã thiết bị khớp nhiều dòng trong eqm_bas');
        throw error;
    }
};


// IT hoàn thành kiểm tra, kể cả khi còn thiết bị không sửa.
exports.CompleteITInventory = async (userNo, inventoryNumber) => {
    await requireIT(userNo);
    const inventoryNo = Number(inventoryNumber);
    if (!/^\d+$/.test(inventoryNumber) || inventoryNo < 1 || inventoryNo > 2147483647) {
        throw ApiError.BadRequest('inventory_no không hợp lệ');
    }

    const employee = await AuthRepository.getEmployee(userNo);
    const employeeName = employee?.emp_name?.trim() || userNo;
    let completed;
    try {
        completed = await InventoryRepository.CompleteITInventory(inventoryNo);
    } catch (error) {
        if (error.number === 51121) throw ApiError.NotFound('Không tìm thấy phiếu kiểm kê');
        if (error.number === 51122) throw ApiError.Conflict('Chỉ được hoàn thành phiếu đang chờ IT (sheet_sta = 1)');
        throw error;
    }

    const { inventory, devices } = completed;
    const summary = {
        inventory_no: inventoryNo,
        sheet_sta: 2,
        pass_count: devices.filter(row => row.status_it === 'pass').length,
        not_check_count: devices.filter(row => row.status_it === 'not_check').length,
        devices
    };
    const wecomNotified = await notifyInventoryClosed({
        ...summary,
        month: inventory.month,
        year: inventory.year,
        updated_at: inventory.updated_at,
        dept_name: inventory.dept_name?.trim() || inventory.dept_no,
        emp_name: inventory.emp_name?.trim() || inventory.user_no,
        performer_name: employeeName,
        it_emp_name: employeeName,
        lack_count: devices.filter(row => row.status === 'lack').length,
        surplus_count: devices.filter(row => row.status === 'surplus').length
    });
    return { inventory_no: inventoryNo, sheet_sta: 2, wecom_notified: wecomNotified };
};

// Xác nhận phiếu ở bước 3 và gửi WeCom sau khi giao dịch hoàn tất.
exports.ConfirmInventory = async (userNo, inventoryNumber) => {
    const inventoryNo = Number(inventoryNumber);
    if (!/^\d+$/.test(inventoryNumber) || inventoryNo < 1 || inventoryNo > 2147483647) {
        throw ApiError.BadRequest('inventory_no không hợp lệ');
    }
    const employee = await AuthRepository.getEmployee(userNo);
    const inventory = await getInventoryDepartment(inventoryNo, userNo);
    const deptNo = await resolveInventoryDepartment(userNo, employee, inventory.dept_no);
    const updated = await InventoryRepository.ConfirmDeptInventorySheet_sta3({ userNo, inventoryNo, deptNo });
    if (!updated) throw ApiError.Conflict('Phiếu không còn chờ bộ phận xác nhận (sheet_sta = 2)');
    const summary = { inventory_no: inventoryNo, sheet_sta: 3 };
    const wecomNotified = await notifyInventoryClosed({
        ...summary,
        ...updated,
        dept_name: inventory.dept_name?.trim() || deptNo,
        performer_name: employee?.emp_name?.trim() || userNo
    });
    return { ...summary, wecom_notified: wecomNotified };
};

// Kiểm tra mã phiếu và xác định phòng ban được xem danh sách thiết bị thiếu hoặc thừa.
exports.GetPendingDepartmentInventory = async (userNo, inventoryNumber, requestedDept) => {
    const inventoryNo = Number(inventoryNumber);
    if (typeof inventoryNumber !== 'string' || !/^\d+$/.test(inventoryNumber) ||
        inventoryNo < 1 || inventoryNo > 2147483647) {
        throw ApiError.BadRequest('inventory_no không hợp lệ');
    }

    const employee = await AuthRepository.getEmployee(userNo);
    const inventory = await getInventoryDepartment(inventoryNo);
    const deptNo = await resolveInventoryDepartment(userNo, employee, requestedDept ?? inventory.dept_no, true);
    return InventoryRepository.GetPendingDepartmentInventory(inventoryNo, deptNo);
};

// Lấy danh sách và đếm toàn bộ phiếu bộ phận đã xác nhận.
exports.GetDepartmentConfirmedInventory = async () => {
    const items = await InventoryRepository.GetDepartmentConfirmedInventory();
    return { total: items.length, items };
};

// Kiểm tra quyền kế toán, hoàn thành phiếu và gửi WeCom sau khi lưu.
exports.ConfirmAccountingInventory = async (userNo, inventoryNumber) => {
    const accountingDept = process.env.ACCOUNTING_DEPT_NO?.trim();
    if (!accountingDept) throw new ApiError(503, 'Chưa cấu hình mã phòng ban kế toán');

    const employee = await AuthRepository.getEmployee(userNo);
    if (employee?.dept_no?.trim().toUpperCase() !== accountingDept.toUpperCase()) {
        throw ApiError.Forbidden('Chỉ bộ phận kế toán được hoàn thành kiểm kê');
    }

    const inventoryNo = Number(inventoryNumber);
    if (!/^\d+$/.test(inventoryNumber) || inventoryNo < 1 || inventoryNo > 2147483647) {
        throw ApiError.BadRequest('inventory_no không hợp lệ');
    }

    let inventory;
    try {
        inventory = await InventoryRepository.ConfirmAccountingInventory(inventoryNo);
    } catch (error) {
        if (error.number === 51131) throw ApiError.NotFound('Không tìm thấy phiếu kiểm kê');
        if (error.number === 51132) throw ApiError.Conflict('Chỉ được hoàn thành phiếu đang chờ kế toán (sheet_sta = 3)');
        throw error;
    }

    const summary = { inventory_no: inventoryNo, sheet_sta: 4, status: 'pass' };
    const wecomNotified = await notifyInventoryClosed({
        ...summary,
        month: inventory.month,
        year: inventory.year,
        updated_at: inventory.updated_at,
        dept_name: inventory.dept_name?.trim() || inventory.dept_no,
        performer_name: employee.emp_name?.trim() || userNo
    });
    return { ...summary, wecom_notified: wecomNotified };
};
