const AuthRepository = require('../Auth/Auth.repository');
const WarehouseITRepository = require('./Warehousing.repository');
const ApiError = require('../../utils/ApiError');

// Kiểm tra quyền IT và dữ liệu trước khi nhập kho thiết bị.
exports.StockInDevice = async (userNo, body) => {
    if (!await AuthRepository.isIT(userNo)) {
        throw ApiError.Forbidden('Chỉ bộ phận IT được nhập kho thiết bị');
    }

    const { equ_no, rem = null } = body ?? {};
    if (typeof equ_no !== 'string' || !/^(915|IT0)/i.test(equ_no.trim())) {
        throw ApiError.BadRequest('Mã thiết bị phải bắt đầu bằng 915 hoặc IT0');
    }
    if (rem !== null && typeof rem !== 'string') {
        throw ApiError.BadRequest('Ghi chú phải là chuỗi hoặc null');
    }

    try {
        return await WarehouseITRepository.StockInDevice({ equNo: equ_no.trim(), userNo, rem });
    } catch (error) {
        if (error.number === 51141) throw ApiError.NotFound('Không tìm thấy thiết bị');
        if (error.number === 51142) throw ApiError.Conflict('Thiết bị không còn ở trạng thái 13');
        if (error.number === 51143) throw ApiError.Conflict('Thiết bị chưa có bộ phận để ghi lịch sử kho');
        if (error.number === 547) throw ApiError.Conflict('Không thể ghi lịch sử kho do thông tin liên kết không hợp lệ');
        throw error;
    }
};
