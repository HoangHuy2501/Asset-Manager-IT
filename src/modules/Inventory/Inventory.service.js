const InventoryRepository = require('./Inventory.repository');
const AuthRepository = require('../Auth/Auth.repository');
const ApiError = require('../../utils/ApiError');

exports.CreateInventory = async (userNo, body) => {
    const { month, year, total_device = null, notes = null } = body || {};
    if (!Number.isInteger(month) || month < 1 || month > 12) {
        throw ApiError.BadRequest('Tháng kiểm kê phải là số nguyên từ 1 đến 12');
    }
    if (!Number.isInteger(year) || year < 1 || year > 9999 || (year === 9999 && month === 12)) {
        throw ApiError.BadRequest('Năm kiểm kê không hợp lệ');
    }
    if (total_device !== null &&
        (!Number.isInteger(total_device) || total_device < 0 || total_device > 2147483647)) {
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
            userNo, deptNo, month, year, totalDevice: total_device, notes
        });
    } catch (error) {
        if (error.number === 2601 || error.number === 2627) {
            throw ApiError.Conflict('Phòng ban đã có phiếu kiểm kê trong kỳ này');
        }
        throw error;
    }
};
