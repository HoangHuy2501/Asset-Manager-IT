const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const asyncHandler = require('../middleware/asyncHandler');
const authenticate = require('../middleware/authenticate');
const controller = require('../modules/Auth/Auth.controller');
const ApiError = require('../utils/ApiError');

const limit = rateLimit({
    windowMs: 60000,
    limit: 30,
    message: { success: false, message: 'Vui lòng thử lại sau một phút' }
});

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
router.post('/register', authenticate, limit, asyncHandler(controller.register));
router.post('/login', limit, asyncHandler(controller.login));
router.get('/me', authenticate, asyncHandler(controller.me));
router.post('/logout', authenticate, asyncHandler(controller.logout));
const employees = require('express').Router();
employees.use(authenticate);
employees.get('/register', (req, res, next) => next(ApiError.BadRequest('Vui lòng nhập mã nhân viên')));
employees.get('/register/:user_no', asyncHandler(controller.getEmployee));
employees.get('/', asyncHandler(controller.listRegisteredEmployees));
employees.use((err, req, res, next) => {
    if (err instanceof ApiError) return next(err);
    console.error('Employee request failed:', err.name, err.code, err.number);
    if (err.code === 'ETIMEOUT') {
        return next(new ApiError(504, 'Truy vấn nhân viên quá thời gian chờ. Vui lòng thử lại.'));
    }
    const message = req.path === '/' ? 'Không thể tải danh sách nhân viên' : 'Không thể tra cứu nhân viên';
    next(new ApiError(500, message));
});
router.use('/employee', employees);
router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ApiError) {
        return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error('Auth error:', err.name, err.code);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
});

module.exports = router;
