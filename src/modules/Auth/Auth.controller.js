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
    const user_no = req.params.user_no;
    // kiểm tra mã nhân viên có tồn tại trong bảng bas_emp
    const emp = await AuthRepository.credentials(user_no);
    if (emp) {
        return res.status(404).json(ApiError.NotFound('Mã nhân viên đã được đăng ký tài khoản'));
    }
    const profile = await AuthRepository.getEmployee(user_no);
    if (!profile) {
        return res.status(404).json(ApiError.NotFound('Không tìm thấy nhân viên'));
    }
    res.json(ApiSuccess.getSelect('Thông tin nhân viên', profile));
}
// danh sách nhân viên đã đăng ký tài khoản
exports.listRegisteredEmployees = async (req, res) => {
    const employees = await AuthRepository.listRegisteredEmployees();
    res.json(ApiSuccess.getSelect('Danh sách nhân viên đã đăng ký tài khoản', employees));
}