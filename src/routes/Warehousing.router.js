var express = require('express');
var router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const ApiError = require('../utils/ApiError');
const authenticate = require('../middleware/authenticate');
const WarehousingController = require('../modules/WarehousingIT/Warehousing.controller');

/* GET home page. */
router.get('/list/status12', authenticate, asyncHandler(WarehousingController.GetListDeviceWarehouse));
router.get('/count', authenticate, asyncHandler(WarehousingController.DashboardWarehouseITCount))
router.get('/list/status13', authenticate, asyncHandler(WarehousingController.GetStockInDevices));
router.get('/logs', authenticate, asyncHandler(WarehousingController.HistoryStockDevice));
router.post('/stock-in', authenticate, asyncHandler(WarehousingController.StockInDevice), (error, req, res, next) => {
    if (res.headersSent || !(error instanceof ApiError)) return next(error);
    return res.status(error.status).json({ success: false, message: error.message });
});
module.exports = router;