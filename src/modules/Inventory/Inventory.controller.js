const IgamentService = require('../../services/Igament.service')
const ApiSuccess = require("../../utils/ApiSuccess");

// danh sách kiểm kê hàng tồn kho
exports.GetListInventory = async (req, res, next) => {
    try {
        const results = await IgamentService.CountMachinesModel()
        return res.json(ApiSuccess.getSelect('dashboard', results));
    } catch (error) {
        return next(error)
    }
}