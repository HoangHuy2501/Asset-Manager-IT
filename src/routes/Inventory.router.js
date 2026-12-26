const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const authenticate = require('../middleware/authenticate');
const InventoryController = require('../modules/Inventory/Inventory.controller');
const ApiError = require('../utils/ApiError');

router.get('/list', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
}, authenticate, InventoryController.GetListInventory);

router.get('/list-device', authenticate, asyncHandler(InventoryController.GetListInventoryDevice));

router.get('/it/pending', authenticate, asyncHandler(InventoryController.GetPendingITInventory));
router.get('/it/pending/count', authenticate, asyncHandler(InventoryController.CountPendingITInventory));
router.get('/it/pending/:inventory_no', authenticate, asyncHandler(InventoryController.GetPendingITInventoryDetails));

router.post('/it/:inventory_no/complete', authenticate, asyncHandler(InventoryController.CompleteITInventory));

router.patch('/it/failures/:id/device', authenticate, asyncHandler(InventoryController.UpdateITFailureDevice));

router.post('/create', authenticate, asyncHandler(InventoryController.CreateInventory));

router.post('/:inventory_no/close', authenticate, asyncHandler(InventoryController.CloseInventory));

router.get('/dept/pending', authenticate, asyncHandler(InventoryController.GetPendingDepartmentInventory));
router.get('/dept/confirmed', authenticate, asyncHandler(InventoryController.GetDepartmentConfirmedInventory));
router.put('/dept/confirm/:inventory_no', authenticate, asyncHandler(InventoryController.ConfirmDeptInventorySheet_sta3));

router.put('/accounting/confirm/:inventory_no', authenticate, asyncHandler(InventoryController.ConfirmAccountingInventory));

router.post('/dept-assignments', authenticate, asyncHandler(InventoryController.CreateDepartmentAssignment));
router.delete('/dept-assignments/:id', authenticate, asyncHandler(InventoryController.DeleteDepartmentAssignment));
router.get('/dept-assignments/user/:user_no', authenticate, asyncHandler(InventoryController.ListDepartmentAssignments));

router.use((error, req, res, next) => {
    if (res.headersSent || !(error instanceof ApiError)) return next(error);
    return res.status(error.status).json({ success: false, message: error.message });
});

module.exports = router;
