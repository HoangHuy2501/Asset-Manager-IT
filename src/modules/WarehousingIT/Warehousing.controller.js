const ApiError = require('../../utils/ApiError');
const WarehouseITService = require('./Warehousing.service');
const ApiSuccess = require('../../utils/ApiSuccess');
const WarehouseITRepository = require('./Warehousing.repository')

//lấy tổng danh sách tất cả thiết bị vật tư trạng thái 12 của IT(915,IT0)
exports.GetListDeviceWarehouse = async (req, res, next) => {
    try {
        const result = await WarehouseITRepository.ListDeviceIT();
        return res.json(ApiSuccess.getSelect('list device for warehouse', result));
    } catch (error) {
        return next(error)
    }
}
//  // đếm các thiết bị trạng thái 12, nhập hôm nay và xuất hôm nay
exports.DashboardWarehouseITCount = async (req, res, next) => {
    try {
        const result = await WarehouseITRepository.DashboardWarehouseCount();
        return res.json(ApiSuccess.getSelect('dashboard count', result));
    } catch (error) {
        return next(error)
    }
}

// Trả danh sách thiết bị đang hoạt động có thể chọn nhập kho.
exports.GetStockInDevices = async (req, res) => {
    const devices = await WarehouseITRepository.ListStockInDevices();
    return res.json(ApiSuccess.getSelect('Danh sách thiết bị có thể nhập kho', devices));
};

// Nhập kho một thiết bị bằng tài khoản IT đang đăng nhập.
exports.StockInDevice = async (req, res) => {
    const data = await WarehouseITService.StockInDevice(req.user.user_no, req.body);
    return res.json(ApiSuccess.updated('Đã nhập kho thiết bị', data));
};

// Trả một trang lịch sử nhập và xuất kho cùng thông tin phân trang.
exports.HistoryStockDevice = async (req, res, next) => {
    const { page, pageSize } = req.query;
    try {
        const result = await WarehouseITRepository.HistoryStockDevice(page, pageSize);
        res.set('Cache-Control', 'no-store');
        return res.json({
            ...ApiSuccess.getSelect('Lịch sử nhập xuất kho IT', result.data),
            pagination: result.pagination
        });
    } catch (error) {
        if (error.message === 'Invalid pagination number' || error.message === 'Pagination offset is too large') {
            const invalidPage = ApiError.BadRequest('page và pageSize phải là số nguyên dương hợp lệ');
            return res.status(invalidPage.status).json({ success: false, message: invalidPage.message });
        }
        return next(error);
    }
};
