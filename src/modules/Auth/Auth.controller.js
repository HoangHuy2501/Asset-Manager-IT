const Auth = require('./Auth.service');
const ApiSuccess = require('../../utils/ApiSuccess');

exports.register = async (req, res) => {
    const account = await Auth.register(req.body, req.user.user_no);
    res.status(201).json(ApiSuccess.created('Đã tạo tài khoản', account));
};

exports.login = async (req, res) => {
    const data = await Auth.login(req.body);
    res.json(ApiSuccess.getSelect('Đăng nhập thành công', data));
};

exports.me = async (req, res) => {
    const profile = await Auth.me(req.user.user_no);
    res.json(ApiSuccess.getSelect('Thông tin nhân viên', profile));
};

exports.logout = async (req, res) => {
    await Auth.logout(req.user.user_no, req.sessionVersion);
    res.json(ApiSuccess.updated('Đã đăng xuất trên tất cả thiết bị', null));
};
