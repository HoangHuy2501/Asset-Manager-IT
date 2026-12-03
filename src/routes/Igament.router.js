var express = require('express');
var router = express.Router();
const IgamentController = require('../controller/Igament.controller');
/* GET home page. */
router.get('/count', IgamentController.GetCountMachineModle);
module.exports = router;