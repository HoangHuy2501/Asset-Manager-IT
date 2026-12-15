const InventoryRepository = require('./Inventory.repository')
const ApiSuccess = require("../../utils/ApiSuccess");

// danh sách kiểm kê hàng tồn kho
exports.GetListInventory = async (req, res, next) => {
    try {
        const results = await InventoryRepository.GetListInventory(req.query.dept_no, req.query.month, req.query.year)
        return res.json(ApiSuccess.getSelect('list inventory', results));
    } catch (error) {
        return next(error)
    }
}