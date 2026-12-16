const InventoryRepository = require('./Inventory.repository');
const AuthRepository = require('../Auth/Auth.repository');
const notifyInventoryClosed = require('./Inventory.wecom.hook');
const ApiError = require('../../utils/ApiError');

exports.CreateInventory = async (userNo, body) => {
    const { total_device, notes = null } = body ?? {};
    if (!Number.isInteger(total_device) || total_device < 0 || total_device > 2147483647) {
        throw ApiError.BadRequest('Tổng thiết bị phải là số nguyên từ 0 đến 2147483647');
    }

    if (notes !== null && typeof notes !== 'string') {
        throw ApiError.BadRequest('Ghi chú phải là chuỗi');
    }

    const employee = await AuthRepository.getEmployee(userNo);
    const deptNo = employee?.dept_no?.trim();
    if (!deptNo) {
        throw ApiError.Forbidden('Tài khoản chưa có phòng ban');
    }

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
        const { id_device, id_device_receive = null, status, notes = null } = row ?? {};
        if (!isDeviceCode(id_device) || !['lack', 'surplus'].includes(status) ||
            (id_device_receive !== null && (status !== 'surplus' || !isDeviceCode(id_device_receive))) ||
            (notes !== null && typeof notes !== 'string')) {
            throw ApiError.BadRequest('Dòng lỗi thiết bị không hợp lệ');
        }

        const device = id_device.trim();
        const key = device.toUpperCase();
        if (devices.has(key)) throw ApiError.BadRequest('Danh sách lỗi có mã thiết bị trùng');
        devices.add(key);
        return { id_device: device, id_device_receive: id_device_receive?.trim() ?? null, status, notes };
    });

    const employee = await AuthRepository.getEmployee(userNo);
    const deptNo = employee?.dept_no?.trim();
    if (!deptNo) throw ApiError.Forbidden('Tài khoản chưa có phòng ban');

    try {
        await InventoryRepository.CloseInventory({ inventoryNo, userNo, deptNo, rows });
    } catch (error) {
        if (error.number === 51101) throw ApiError.Forbidden('Bạn không có quyền chốt phiếu kiểm kê này');
        if (error.number === 51102) throw ApiError.Conflict('Chỉ được chốt phiếu kiểm kê khi sheet_sta = 0');
        if (error.number === 2601 || error.number === 2627) throw ApiError.Conflict('Mã thiết bị bị trùng trong phiếu kiểm kê');
        throw error;
    }

    const summary = { inventory_no: inventoryNo, sheet_sta: 1, result, fail_count: rows.length };
    const wecomNotified = await notifyInventoryClosed({ ...summary, user_no: userNo, dept_no: deptNo });
    return { ...summary, wecom_notified: wecomNotified };
};

function isDeviceCode(value) {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 30;
}
