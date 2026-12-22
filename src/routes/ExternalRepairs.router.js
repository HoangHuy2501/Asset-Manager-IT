var express = require('express');
var router = express.Router();
const ExternalRepairsController = require('../modules/ExternalRepairs/ExternalRepairs.controller')
/* GET home page. */
router.get('/dashboard/count', ExternalRepairsController.GetCountDashboardExternalRepairs);
module.exports = router;