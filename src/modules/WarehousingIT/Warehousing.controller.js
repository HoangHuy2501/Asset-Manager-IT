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

// Trả lịch sử nhập và xuất kho IT.
exports.GetWarehouseLogs = async (req, res) => {
    const { data, pagination } = await WarehouseITService.ListWarehouseLogs(req.query);
    res.set('Cache-Control', 'no-store');
    return res.json({ ...ApiSuccess.getSelect('Lịch sử nhập xuất kho IT', data), pagination });
};

// trả dữ liệu Xu hướng cấp lại bộ phận theo tháng
exports.ReissuanceTrendByMonth = async (req, res, next) => {
    try {
        const data = await WarehouseITService.ReissuanceTrendByMonth();
        return res.json(ApiSuccess.updated('Xu hướng cấp lại bộ phận theo tháng', data));
    } catch (error) {
        return next(error)
    }
}

// đếm số lượng phân bố status in ('stock_out','t8_out')
exports.CountAllocate = async (req, res, next) => {
    try {
        const data = await WarehouseITRepository.CountAllocate()
        return res.json(ApiSuccess.updated('Xu hướng cấp lại bộ phận theo tháng', data));
    } catch (error) {
        return next(error)
    }
}

// Xuất thiết bị từ kho IT cho người nhận và phòng ban được chọn.
exports.StockOutDevice = async (req, res) => {
    const data = await WarehouseITService.StockOutDevice(req.user.user_no, req.body);
    return res.json(ApiSuccess.updated('Đã xuất kho thiết bị', data));
};
