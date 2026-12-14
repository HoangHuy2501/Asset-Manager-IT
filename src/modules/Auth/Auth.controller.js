const Auth = require('./Auth.service');
const AuthRepository = require('./Auth.repository');
const ApiSuccess = require('../../utils/ApiSuccess');
const ApiError = require('../../utils/ApiError');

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

// lấy thông tin nhân viên để đăng ký
exports.getEmployee = async (req, res) => {
    const userNo = req.params.user_no.trim();
    if (!userNo || userNo.length > 20) {
        throw ApiError.BadRequest('Mã nhân viên phải có từ 1 đến 20 ký tự');
    }
    const employee = await AuthRepository.getEmployee(userNo);
    if (!employee) throw ApiError.NotFound('Không tìm thấy nhân viên');
    const { registered, ...profile } = employee;
    if (registered) throw ApiError.Conflict('Mã nhân viên đã được đăng ký tài khoản');
    res.json(ApiSuccess.getSelect('Thông tin nhân viên', profile));
};
// danh sách nhân viên đã đăng ký tài khoản
exports.listRegisteredEmployees = async (req, res) => {
    const employees = await AuthRepository.listRegisteredEmployees();
    res.json(ApiSuccess.getSelect('Danh sách nhân viên đã đăng ký tài khoản', employees));
}