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
