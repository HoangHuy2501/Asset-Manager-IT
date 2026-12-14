const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const ApiError = require('../../utils/ApiError');
const repository = require('./Auth.repository');

const issuer = 'asset-manager-it-v2';
const { randomBytes, createCipheriv, createDecipheriv, timingSafeEqual } = require('node:crypto');
const prefix = 'asm:v1:';

function encryptionKey() {
    const key = process.env.ASM_PASSWORD_KEY;
    if (!/^[0-9a-f]{64}$/i.test(key || '') || key === process.env.JWT_SECRET) {
        throw new ApiError(503, 'Cần ASM_PASSWORD_KEY riêng gồm 64 ký tự hex');
    }
    return Buffer.from(key, 'hex');
}

function encrypt(pass) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
    const data = Buffer.concat([cipher.update(pass, 'utf8'), cipher.final()]);
    return prefix + Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function equal(a, b) {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
}

async function matches(pass, stored) {
    if (!stored) return false;
    if (/^\$2[aby]\$/.test(stored)) return bcrypt.compare(pass, stored);
    if (!stored.startsWith(prefix)) return equal(pass, stored);
    const key = encryptionKey();
    try {
        const raw = Buffer.from(stored.slice(prefix.length), 'base64');
        const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
        decipher.setAuthTag(raw.subarray(12, 28));
        return equal(pass, Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]));
    } catch {
        return false;
    }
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
    try {
        const account = await repository.create(userNo, encrypt(pass));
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
    if (!account || !await matches(pass, account.pass)) {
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
