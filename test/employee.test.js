const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const auth = require('../src/modules/Auth/Auth.service');
const repo = require('../src/modules/Auth/Auth.repository');
const ApiError = require('../src/utils/ApiError');

test('Employee routes report errors as JSON and preserve successful responses', async t => {
    t.mock.method(auth, 'authenticate', async token => {
        if (!token) throw ApiError.Unauthorized('Thiếu Bearer token');
        return { user_no: 'IT01' };
    });
    const profile = { user_no: 'NV01', emp_name: 'An', dept_no: 'IT', dept_name: 'IT' };
    let failure;
    t.mock.method(repo, 'getEmployee', async id => {
        if (failure) throw failure;
        if (id === 'missing') return;
        return { ...profile, registered: Number(id === 'taken') };
    });
    t.mock.method(repo, 'listRegisteredEmployees', async () => {
        if (failure) throw failure;
        return [];
    });
    const app = express();
    app.use('/api/auth', require('../src/routes/Auth.router'));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await require('node:events').once(server, 'listening');
    async function get(path, status, message) {
        const url = 'http://127.0.0.1:' + server.address().port + '/api/auth/employee' + path;
        const res = await fetch(url, { headers: status === 401 ? {} : { Authorization: 'Bearer test' } });
        assert.equal(res.status, status);
        const json = await res.json();
        if (message) assert.deepEqual(json, { success: false, message });
        return json.data;
    }
    await get('/register/', 400, 'Vui lòng nhập mã nhân viên');
    await get('/register/%20', 400, 'Mã nhân viên phải có từ 1 đến 20 ký tự');
    await get('/register/missing', 404, 'Không tìm thấy nhân viên');
    await get('/register/taken', 409, 'Mã nhân viên đã được đăng ký tài khoản');
    assert.deepEqual(await get('/register/NV01', 200), profile);
    assert.deepEqual(await get('', 200), []);
    for (const path of ['', '/register/NV01']) {
        await get(path, 401, 'Thiếu Bearer token');
        failure = Object.assign(new Error('private details'), { code: 'ETIMEOUT' });
        await get(path, 504, 'Truy vấn nhân viên quá thời gian chờ. Vui lòng thử lại.');
        failure = new Error('private details');
        await get(path, 500, path ? 'Không thể tra cứu nhân viên' : 'Không thể tải danh sách nhân viên');
    }
});
