var express = require('express');
var router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const authenticate = require('../middleware/authenticate');
const ExternalRepairsController = require('../modules/ExternalRepairs/ExternalRepairs.controller')
/* GET home page. */
router.get('/dashboard/count', authenticate, asyncHandler(ExternalRepairsController.GetCountDashboardExternalRepairs));
module.exports = router;