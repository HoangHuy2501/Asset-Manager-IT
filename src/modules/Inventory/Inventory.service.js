const InventoryRepository = require('./Inventory.repository');
const AuthRepository = require('../Auth/Auth.repository');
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
