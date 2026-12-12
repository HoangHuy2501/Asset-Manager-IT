var express = require('express');
var router = express.Router();
const DepartmentController = require('../modules/Department/Department.controller');
/* GET home page. */
router.get('/list', DepartmentController.GetListDepartment);
module.exports = router;