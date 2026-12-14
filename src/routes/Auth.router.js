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
router.get('/employee/register/:user_no', authenticate, asyncHandler(controller.getEmployee));
router.get('/employee', authenticate, asyncHandler(controller.listRegisteredEmployees));
router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ApiError) {
        return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error('Auth error:', err.name, err.code);
    res.status(500).json({ success: false, message: 'Lỗi máy chủ' });
});

module.exports = router;
