var express = require('express');
var router = express.Router();
const InventoryController = require('../modules/Inventory/Inventory.controller');
/* GET home page. */
router.get('/list', InventoryController.GetListInventory);
module.exports = router;