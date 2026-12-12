const DepartmentRepository = require('./Department.repository')
const ApiSuccess = require("../../utils/ApiSuccess");

// danh sách bộ phận
exports.GetListDepartment = async (req, res, next) => {
    try {
        const results = await DepartmentRepository.GetListDepartment()
        return res.json(ApiSuccess.getSelect('dashboard', results));
    } catch (error) {
        return next(error)
    }
}