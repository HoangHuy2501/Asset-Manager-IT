var express = require('express');
var router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const authenticate = require('../middleware/authenticate');
const WarehousingController = require('../modules/WarehousingIT/Warehousing.controller');

/* GET home page. */
router.get('/list/status12', authenticate, asyncHandler(WarehousingController.GetListDeviceWarehouse));
router.get('/count', authenticate, asyncHandler(WarehousingController.DashboardWarehouseITCount))
module.exports = router;