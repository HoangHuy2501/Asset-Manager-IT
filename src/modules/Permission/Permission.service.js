const repo = require('./Permission.repository');
const ApiError = require('../../utils/ApiError');

function department(value) {
    if (!/^[A-Za-z0-9_.-]{1,20}$/.test(value)) throw ApiError.BadRequest('Mã bộ phận không hợp lệ');
    return value;
}

exports.list = repo.list;
exports.details = async dept => {
    const rows = await repo.details(department(dept));
    if (!rows) throw ApiError.NotFound('Không tìm thấy bộ phận');
    return rows;
};

async function replace(dept, keys) {
    try {
        return await repo.replace(department(dept), keys);
    } catch (err) {
        if (err.number === 51001) throw ApiError.NotFound('Không tìm thấy bộ phận');
        if (err.number === 51002) throw ApiError.BadRequest('Có key quyền không tồn tại');
        throw err;
    }
}

exports.update = (dept, body) => {
    const keys = body?.permissions;
    if (!Array.isArray(keys) || !keys.length || keys.length > 2000 ||
        keys.some(k => typeof k !== 'string' || !k.trim() || k.length > 100 || k.trim() !== k) ||
        new Set(keys).size !== keys.length) {
        throw ApiError.BadRequest('permissions phải là mảng key không rỗng, không trùng. Dùng DELETE để xóa hết.');
    }
    return replace(dept, keys);
};

exports.clear = dept => replace(dept, []);

// Chuẩn hóa mã tài khoản hoặc phòng ban theo độ dài cột.
function assignmentCode(value, field) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 20) {
        throw ApiError.BadRequest(`${field} không hợp lệ`);
    }
    return value.trim();
}

// Tạo phân công cho tài khoản sau khi router kiểm tra quyền IT.
exports.CreateDepartmentAssignment = async body => {
    const userNo = assignmentCode(body?.user_no, 'user_no');
    const deptNo = assignmentCode(body?.dept_no, 'dept_no');
    try {
        return await repo.CreateDepartmentAssignment(userNo, deptNo);
    } catch (error) {
        if (error.number === 2601 || error.number === 2627) {
            throw ApiError.Conflict('Tài khoản đã được gán phòng ban này');
        }
        if (error.number === 547) throw ApiError.BadRequest('Tài khoản hoặc phòng ban không tồn tại');
        throw error;
    }
};

// Xóa phân công theo khóa chính sau khi router kiểm tra quyền IT.
exports.DeleteDepartmentAssignment = async value => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || id < 1 || id > 2147483647) {
        throw ApiError.BadRequest('ID phân công không hợp lệ');
    }
    if (!await repo.DeleteDepartmentAssignment(id)) {
        throw ApiError.NotFound('Không tìm thấy phân công kiểm kê');
    }
};

// Lấy phân công theo mã tài khoản đã được kiểm tra quyền tại router.
exports.ListDepartmentAssignments = userNo => repo.ListDepartmentAssignments(assignmentCode(userNo, 'user_no'));
