const ApiError = require('../../utils/ApiError');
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