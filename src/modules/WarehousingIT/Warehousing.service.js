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

function pageNumber(value, fallback, max, field) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > max) {
        throw ApiError.BadRequest(`${field} phải là số nguyên từ 1 đến ${max}`);
    }
    return Number(value);
}

function localDate(value, field) {
    if (value === undefined) return null;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        && value >= '0001-01-02' && value <= '9999-12-31') {
        const date = new Date(value + 'T00:00:00Z');
        if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) {
            return value;
        }
    }
    throw ApiError.BadRequest(`${field} phải là ngày hợp lệ dạng YYYY-MM-DD`);
}

exports.ListWarehouseLogs = async ({ page, pageSize, from_date, to_date }) => {
    const current = pageNumber(page, 1, 2147483647, 'page');
    const size = pageNumber(pageSize, 20, 100, 'pageSize');
    const from = localDate(from_date, 'from_date');
    const to = localDate(to_date, 'to_date');
    if (from && to && from > to) {
        throw ApiError.BadRequest('from_date không được sau to_date');
    }

    // Midnight in Vietnam. The upper bound is exclusive.
    const start = from && new Date(from + 'T00:00:00+07:00');
    const end = to && new Date(to + 'T00:00:00+07:00');
    if (end) end.setUTCDate(end.getUTCDate() + 1);
    const { data, totalItems } = await WarehouseITRepository.ListWarehouseLogs({
        start, end, offset: (current - 1) * size, size
    });
    const totalPages = Math.ceil(totalItems / size);
    return {
        data,
        pagination: {
            page: current, pageSize: size, totalItems, totalPages,
            hasNextPage: current < totalPages, hasPreviousPage: current > 1
        }
    };
};

// Lấy số lượt cấp lại bộ phận theo tháng.
exports.ReissuanceTrendByMonth = () => WarehouseITRepository.ReissuanceTrendByMonth();

// Kiểm tra quyền IT và thông tin bàn giao trước khi xuất kho.
exports.StockOutDevice = async (actor, body) => {
    if (!await AuthRepository.isIT(actor)) {
        throw ApiError.Forbidden('Chỉ bộ phận IT được xuất kho thiết bị');
    }

    const { equ_no, user_no, dept_no } = body ?? {};
    if (typeof equ_no !== 'string' || !/^(915|IT0)/i.test(equ_no.trim())) {
        throw ApiError.BadRequest('Mã thiết bị phải bắt đầu bằng 915 hoặc IT0');
    }
    if ([user_no, dept_no].some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 20)) {
        throw ApiError.BadRequest('Cần gửi mã người nhận và mã phòng ban hợp lệ');
    }

    try {
        return await WarehouseITRepository.StockOutDevice({
            equNo: equ_no.trim(),
            recipientNo: user_no.trim(),
            deptNo: dept_no.trim(),
            actor
        });
    } catch (error) {
        if (error.number === 51144) throw ApiError.NotFound('Không tìm thấy thiết bị');
        if (error.number === 51145) throw ApiError.Conflict('Thiết bị không còn ở trạng thái 12');
        if (error.number === 51146) throw ApiError.BadRequest('Người nhận không thuộc phòng ban được chọn');
        if (error.number === 547) throw ApiError.Conflict('Không thể xuất kho do thông tin liên kết không hợp lệ');
        throw error;
    }
};
