const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const auth = require('../src/modules/Auth/Auth.service');
const accounts = require('../src/modules/Auth/Auth.repository');
const repo = require('../src/modules/Permission/Permission.repository');
const ApiError = require('../src/utils/ApiError');

test('Only current IT can list, inspect, replace and clear department grants', async t => {
    let it = false;
    t.mock.method(auth, 'authenticate', async token => {
        if (!token) throw ApiError.Unauthorized();
        return { user_no: '10224', dept_no: 'DO0005' };
    });
    t.mock.method(accounts, 'isIT', async () => it);
    const dept = { dept_no: 'HR', dept_name: 'Nhân sự' };
    const modules = ['dashboard', 'warehouse'];
    let grants = ['dashboard'];
    t.mock.method(repo, 'list', async () => [{ ...dept, user_count: 3, permission_count: grants.length }]);
    t.mock.method(repo, 'details', async id => id !== 'HR' ? null : modules.map(module_name => ({
        ...dept, module_name, status: Number(grants.includes(module_name))
    })));
    t.mock.method(repo, 'replace', async (id, keys) => {
        if (id !== 'HR') throw Object.assign(new Error(), { number: 51001 });
        if (keys.some(k => !modules.includes(k))) throw Object.assign(new Error(), { number: 51002 });
        grants = keys;
        return { dept_no: id, permission_count: grants.length };
    });
    const app = express();
    app.use(express.json(), require('../src/routes/Permission.router'));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await require('node:events').once(server, 'listening');
    async function call(method, path, status, body, token = true) {
        const res = await fetch('http://127.0.0.1:' + server.address().port + path, {
            method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer test' }) },
            body: JSON.stringify(body)
        });
        assert.equal(res.status, status);
        return (await res.json()).data;
    }
    const path = '/HR/modules';
    for (const [method, url] of [['GET', '/list'], ['GET', path], ['PUT', path], ['DELETE', path]]) {
        await call(method, url, 401, undefined, false);
        await call(method, url, 403);
    }
    it = true;
    assert.deepEqual(await call('GET', '/list', 200), [{ ...dept, user_count: 3, permission_count: 1 }]);
    assert.deepEqual((await call('GET', path, 200)).map(x => x.status), [1, 0]);
    for (const permissions of [[], null, [1], ['dashboard', 'dashboard'], ['unknown']]) {
        await call('PUT', path, 400, { permissions });
    }
    assert.deepEqual(grants, ['dashboard']);
    await call('GET', '/missing/modules', 404);
    await call('DELETE', '/missing/modules', 404);
    await call('PUT', path, 200, { permissions: ['warehouse'] });
    assert.deepEqual((await call('GET', path, 200)).map(x => x.status), [0, 1]);
    await call('DELETE', path, 200);
    assert.equal((await call('DELETE', path, 200)).permission_count, 0);
    assert.deepEqual((await call('GET', path, 200)).map(x => x.status), [0, 0]);
});
