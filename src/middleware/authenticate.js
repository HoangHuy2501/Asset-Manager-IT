const asyncHandler = require('./asyncHandler');
const Auth = require('../modules/Auth/Auth.service');

module.exports = asyncHandler(async (req, res, next) => {
    const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
    const session = await Auth.authenticate(match?.[1]);
    req.user = { user_no: session.user_no, dept_no: session.dept_no };
    req.sessionVersion = session.version;
    next();
});
