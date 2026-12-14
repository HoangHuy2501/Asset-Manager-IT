const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const repo = require('../src/modules/Auth/Auth.repository');

test('IT provisioning, 365-day token, profile and revocation', async t => {
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    process.env.ASM_PASSWORD_KEY = randomBytes(32).toString('hex');
    const accounts = new Map();
    const pass = 'test-only-password';
    const people = {
        IT01: { user_no: 'IT01', dept_no: 'DO0005', dept_name: 'IT', emp_name: 'An' },
        NV01: { user_no: 'NV01', dept_no: 'HR', dept_name: 'HR', emp_name: 'Bình' }
    };
    accounts.set('IT01', { user_no: 'IT01', pass: await bcrypt.hash(pass, 4), version: '1', active: 1 });
    t.mock.method(repo, 'credentials', async id => ({ ...accounts.get(id), dept_no: people[id]?.dept_no }));
    t.mock.method(repo, 'isActive', async (id, v) => {
        const a = accounts.get(id);
        return a?.active && a.version === v;
    });
    t.mock.method(repo, 'isIT', async id => people[id].dept_no === 'DO0005');
    const permissions = [];
    t.mock.method(repo, 'profile', async id => ({ ...people[id], permissions }));
    t.mock.method(repo, 'create', async (id, storedPass) => {
        if (!people[id]) return;
        if (accounts.has(id)) throw Object.assign(new Error(), { number: 2627 });
        accounts.set(id, { user_no: id, pass: storedPass, version: '1', active: 1 });
        return { user_no: id, active: 1 };
    });
    t.mock.method(repo, 'revoke', async id => { accounts.get(id).version = '2'; });
    const app = express();
    app.use(express.json(), require('../src/routes/Auth.router'));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await require('node:events').once(server, 'listening');
    async function call(path, status, body, token) {
        const res = await fetch('http://127.0.0.1:' + server.address().port + '/' + path, {
            method: path === 'me' ? 'GET' : 'POST',
            headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
            body: JSON.stringify(body)
        });
        assert.equal(res.status, status, path);
        return (await res.json()).data;
    }
    const input = { user_no: 'NV01', pass };
    await call('register', 401, input);
    await call('login', 400, {});
    await call('login', 401, { user_no: 'IT01', pass: 'wrong' });
    const it = await call('login', 200, { user_no: 'IT01', pass });
    const claims = jwt.verify(it.token, process.env.JWT_SECRET);
    assert.equal(claims.user_no, 'IT01');
    assert.equal(claims.dept_no, 'DO0005');
    assert.deepEqual(Object.keys(claims).sort(), ['dept_no', 'exp', 'iat', 'iss', 'jti', 'user_no']);
    assert.equal(claims.exp - claims.iat, 365 * 86400);
    await call('register', 404, { ...input, user_no: 'missing' }, it.token);
    assert.deepEqual(await call('register', 201, input, it.token), { user_no: 'NV01', active: 1 });
    const stored = accounts.get('NV01').pass;
    assert.match(stored, /^asm:v1:/);
    accounts.get('NV01').pass = stored.slice(0, -4) + 'AAAA';
    await call('login', 401, input);
    accounts.get('NV01').pass = stored;
    await call('register', 409, input, it.token);
    await call('login', 401, { ...input, pass: 'wrong' });
    const { token } = await call('login', 200, input);
    assert.equal(repo.profile.mock.callCount(), 0);
    assert.deepEqual(await call('me', 200, undefined, token), { ...people.NV01, permissions: [] });
    permissions.push('dashboard', 'warehouse');
    assert.deepEqual(await call('me', 200, undefined, token), { ...people.NV01, permissions });
    await call('register', 403, { ...input, dept_no: 'DO0005' }, token);
    people.IT01.dept_no = 'HR';
    await call('register', 403, input, it.token);
    assert.equal((await call('me', 200, undefined, it.token)).dept_no, 'HR');
    await call('me', 401, undefined, token + 'bad');
    await call('logout', 200, undefined, token);
    await call('me', 401, undefined, token);
    const fresh = await call('login', 200, input);
    accounts.get('NV01').active = 0;
    await call('me', 401, undefined, fresh.token);
});

test('profile maps SQL rows to permission keys, preserving order', async t => {
    const sql = require('mssql');
    const employee = { user_no: '10224', emp_name: 'Huỳnh Trần Lai', dept_no: 'DO0005', dept_name: 'IT' };
    let rows = [{ ...employee, module_name: null }];
    t.mock.method(sql.Request.prototype, 'query', async function () {
        assert.equal(this.parameters.user_no.value, employee.user_no);
        return { recordset: rows };
    });
    const db = require('../src/config/connectData');
    const pool = new sql.ConnectionPool({ server: 'localhost' });
    t.mock.method(db, 'getPool', async () => pool);
    const repository = repo;
    assert.deepEqual(await repository.profile(employee.user_no), { ...employee, permissions: [] });
    rows = ['dashboard', 'warehouse', 'warehouse'].map(module_name => ({ ...employee, module_name }));
    assert.deepEqual(await repository.profile(employee.user_no), {
        ...employee, permissions: ['dashboard', 'warehouse']
    });
});

test('legacy accounts require the correct password and old tokens are rejected', async t => {
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    const service = require('../src/modules/Auth/Auth.service');
    const user = { user_no: 'IT01', dept_no: 'DO0005', pass: 'legacy-test', version: '1' };
    t.mock.method(repo, 'credentials', async () => user);
    t.mock.method(repo, 'isActive', async () => true);
    await assert.rejects(service.login({ user_no: user.user_no, pass: 'wrong' }), { status: 401 });
    const { token } = await service.login(user);
    assert.equal((await service.authenticate(token)).user_no, user.user_no);
    const old = jwt.sign({ user_no: user.user_no, dept_no: user.dept_no }, process.env.JWT_SECRET,
        { issuer: 'asset-manager-it', jwtid: '1', expiresIn: '365d' });
    await assert.rejects(service.authenticate(old), { status: 401 });
});
