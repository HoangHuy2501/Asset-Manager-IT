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
