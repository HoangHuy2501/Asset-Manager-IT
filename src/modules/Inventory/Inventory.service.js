const InventoryRepository = require('./Inventory.repository');
const AuthRepository = require('../Auth/Auth.repository');
const ApiError = require('../../utils/ApiError');

exports.CreateInventory = async (userNo, body) => {
    if (!body || Object.keys(body).some(key => key !== 'total_device')) {
        throw ApiError.BadRequest('Chỉ chấp nhận trường total_device');
    }

    const { total_device } = body;
    if (!Number.isInteger(total_device) || total_device < 0 || total_device > 2147483647) {
        throw ApiError.BadRequest('Tổng thiết bị phải là số nguyên từ 0 đến 2147483647');
    }

    const employee = await AuthRepository.getEmployee(userNo);
    const deptNo = employee?.dept_no?.trim();
    if (!deptNo) {
        throw ApiError.Forbidden('Tài khoản chưa có phòng ban');
    }

    try {
        return await InventoryRepository.CreateInventory({
            userNo, deptNo, totalDevice: total_device
        });
    } catch (error) {
        if (error.number === 2601 || error.number === 2627) {
            throw ApiError.Conflict('Phòng ban đã có phiếu kiểm kê trong kỳ này');
        }
        throw error;
    }
};
