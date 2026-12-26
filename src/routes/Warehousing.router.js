var express = require('express');
var router = express.Router();
const WarehousingController = require('../modules/WarehousingIT/Warehousing.controller');
/* GET home page. */
router.get('/list/status12', WarehousingController.GetListDeviceWarehouse);
module.exports = router;