var express = require('express');
var router = express.Router();
const IgamentController = require('../modules/Igament/Igament.controller');
/* GET home page. */
router.get('/count', IgamentController.GetCountMachineModel);
module.exports = router;