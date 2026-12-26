const router = require('express').Router();
const authenticate = require('../middleware/authenticate');
const wrap = require('../middleware/asyncHandler');
const auth = require('../modules/Auth/Auth.repository');
const controller = require('../modules/Permission/Permission.controller');
const ApiError = require('../utils/ApiError');

router.get('/dept-assignments', authenticate, wrap(controller.ListDepartmentAssignments));

router.use(authenticate, wrap(async (req, res, next) => {
    if (!await auth.isIT(req.user.user_no)) {
        throw ApiError.Forbidden('Chỉ phòng IT (DO0005) được quản lý quyền');
    }
    res.set('Cache-Control', 'no-store');
    next();
}));

router.get('/dept-assignments/user/:user_no', wrap(controller.ListDepartmentAssignmentsByUser));
router.post('/dept-assignments', wrap(controller.CreateDepartmentAssignment));
router.delete('/dept-assignments/:id', wrap(controller.DeleteDepartmentAssignment));

router.get('/list', wrap(controller.list));
router.get('/:dept_no/modules', wrap(controller.details));
router.put('/:dept_no/modules', wrap(controller.update));
router.delete('/:dept_no/modules', wrap(controller.clear));

router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ApiError) {
        return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error('Permission error:', err.code, err.number);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
});

module.exports = router;
