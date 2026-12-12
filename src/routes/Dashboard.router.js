var express = require('express');
var router = express.Router();
const DashboardController = require('../modules/Dashboard/Dashboard.controller');
/* GET home page. */
router.get('/dashboard', DashboardController.GetAllDeviceIT);
module.exports = router;