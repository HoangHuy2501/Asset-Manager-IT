const jwt = require('jsonwebtoken');
const ApiError = require('../../utils/ApiError');
const repository = require('./Auth.repository');

const { timingSafeEqual } = require('node:crypto');
const issuer = 'asset-manager-it-v2';

function matches(pass, stored) {
    if (!stored || /^\$2[aby]\$|^asm:v1:/.test(stored)) return false;
    const input = Buffer.from(pass);
    const expected = Buffer.from(stored);
    return input.length === expected.length && timingSafeEqual(input, expected);
}

const lifetime = '365d';

function secret() {
    const key = process.env.JWT_SECRET?.trim();
    if (!key || key.length < 32 || key.startsWith("CHANGE_THIS_TO")) {
        throw new ApiError(503, 'Cần cấu hình JWT_SECRET ít nhất 32 ký tự');
    }
    return key;
}

function credentials(body) {
    const { user_no, pass } = body || {};
    if (typeof user_no !== 'string' || !user_no.trim() || user_no.trim().length > 20 ||
        typeof pass !== 'string' || !pass.trim() || Buffer.byteLength(pass) > 72) {
        throw ApiError.BadRequest('Cần user_no tối đa 20 ký tự và pass tối đa 72 byte');
    }
    return { userNo: user_no.trim(), pass };
}

exports.register = async (body, creator) => {
    if (!await repository.isIT(creator)) {
        throw ApiError.Forbidden('Chỉ phòng IT (DO0005) được tạo tài khoản');
    }
    const { userNo, pass } = credentials(body);
    if (/^\$2[aby]\$|^asm:v1:/.test(pass)) {
        throw ApiError.BadRequest('Mật khẩu có tiền tố dành riêng cho dữ liệu cũ');
    }
    try {
        const account = await repository.create(userNo, pass);
        if (!account) throw ApiError.NotFound('Mã nhân viên không tồn tại');
        return account;
    } catch (error) {
        if ([2601, 2627].includes(error.number)) {
            throw ApiError.Conflict('Tài khoản đã được đăng ký');
        }
        throw error;
    }
};

exports.login = async body => {
    const { userNo, pass } = credentials(body);
    const key = secret();
    const account = await repository.credentials(userNo);
    if (!account || !matches(pass, account.pass)) {
        throw ApiError.Unauthorized('Sai mã nhân viên, mật khẩu hoặc tài khoản chưa hoạt động');
    }
    const token = jwt.sign({ user_no: account.user_no, dept_no: account.dept_no?.trim() ?? null }, key, {
        algorithm: 'HS256', jwtid: account.version, issuer, expiresIn: lifetime
    });
    return { token, expiresIn: lifetime };
};

exports.authenticate = async token => {
    if (!token) throw ApiError.Unauthorized('Thiếu Bearer token');
    const key = secret();
    let payload;
    try {
        payload = jwt.verify(token, key, { algorithms: ['HS256'], issuer, maxAge: lifetime });
    } catch {
        throw ApiError.Unauthorized('Token không hợp lệ hoặc đã hết hạn');
    }
    if (!payload.user_no || !payload.jti || !payload.exp) throw ApiError.Unauthorized();
    if (!await repository.isActive(payload.user_no, payload.jti)) {
        throw ApiError.Unauthorized('Phiên đăng nhập đã bị thu hồi');
    }
    return { user_no: payload.user_no, dept_no: payload.dept_no, version: payload.jti };
};

exports.me = async userNo => {
    const profile = await repository.profile(userNo);
    if (!profile) throw ApiError.Unauthorized('Không tìm thấy nhân viên');
    return profile;
};

exports.logout = repository.revoke;
