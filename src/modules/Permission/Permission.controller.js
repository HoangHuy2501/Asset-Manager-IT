const service = require('./Permission.service');
const success = require('../../utils/ApiSuccess');

exports.list = async (req, res) => {
    res.json(success.getSelect('Danh sách bộ phận', await service.list()));
};

exports.details = async (req, res) => {
    res.json(success.getSelect('Quyền của bộ phận', await service.details(req.params.dept_no)));
};

exports.update = async (req, res) => {
    const result = await service.update(req.params.dept_no, req.body);
    res.json(success.updated('Đã cập nhật quyền', result));
};

exports.clear = async (req, res) => {
    res.json(success.updated('Đã thu hồi toàn bộ quyền', await service.clear(req.params.dept_no)));
};

// Thêm một phòng ban kiểm kê cho tài khoản.
exports.CreateDepartmentAssignment = async (req, res) => {
    const data = await service.CreateDepartmentAssignment(req.body);
    return res.status(201).json(success.created('Đã gán phòng ban kiểm kê', data));
};

// Xóa một phân công kiểm kê theo ID.
exports.DeleteDepartmentAssignment = async (req, res) => {
    await service.DeleteDepartmentAssignment(req.params.id);
    return res.json(success.deleted('Đã xóa phân công kiểm kê'));
};

// Trả phòng ban chính và các phòng ban kiểm kê đã gán cho tài khoản.
async function sendDepartmentAssignments(res, userNo) {
    const { primaryDepartment, assignments } = await service.ListDepartmentAssignments(userNo);
    res.set('Cache-Control', 'no-store');
    return res.json({
        ...success.getSelect('Danh sách phòng ban kiểm kê', assignments),
        primary_department: primaryDepartment
    });
}

// Trả phân công của tài khoản trong phiên đăng nhập.
exports.ListDepartmentAssignments = (req, res) => sendDepartmentAssignments(res, req.user.user_no);

// Tra cứu phân công của tài khoản được IT chọn.
exports.ListDepartmentAssignmentsByUser = (req, res) => sendDepartmentAssignments(res, req.params.user_no);
