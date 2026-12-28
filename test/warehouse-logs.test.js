const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const db = require('../src/config/connectData');
const auth = require('../src/modules/Auth/Auth.service');

test('warehouse logs paginate and filter by Vietnam calendar days', async t => {
    const params = {};
    let statement, total = '41', rows = [{ device_no: 'IT01' }];
    t.mock.method(auth, 'authenticate', async () => ({ user_no: 'IT01' }));
    t.mock.method(db, 'getPool', async () => ({
        request() {
            return {
                input(name, type, value) { params[name] = value; return this; },
                async query(sql) {
                    statement = sql;
                    return { recordsets: [[{ totalItems: total }], rows] };
                }
            };
        }
    }));
    const app = express();
    app.use('/api/warehouse', require('../src/routes/Warehousing.router'));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await require('node:events').once(server, 'listening');
    async function get(query, status = 200) {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/warehouse/logs?' + query);
        assert.equal(response.status, status, query);
        return response.json();
    }
    const first = await get('');
    assert.deepEqual(first.data, rows);
    assert.deepEqual(first.pagination, {
        page: 1, pageSize: 20, totalItems: 41, totalPages: 3,
        hasNextPage: true, hasPreviousPage: false
    });
    assert.deepEqual(params, { offset: 0, size: 20 });
    assert.match(statement, /ORDER BY created_at DESC, id DESC\s+OFFSET @offset ROWS FETCH NEXT @size/);
    await get('from_date=2026-12-01');
    assert.match(statement, /created_at >= @start/);
    assert.doesNotMatch(statement, /@endExclusive/);
    await get('to_date=2026-12-31');
    assert.doesNotMatch(statement, /@start/);
    assert.equal(params.endExclusive.toISOString(), '2026-12-31T17:00:00.000Z');
    rows = [];
    const beyond = await get('page=6&pageSize=10&from_date=2024-02-29&to_date=2024-02-29');
    assert.equal(params.offset, 50);
    assert.equal(params.size, 10);
    assert.equal(params.start.toISOString(), '2024-02-28T17:00:00.000Z');
    assert.equal(params.endExclusive.toISOString(), '2024-02-29T17:00:00.000Z');
    assert.equal(statement.split('created_at >= @start AND created_at < @endExclusive').length, 3);
    assert.deepEqual(beyond.data, []);
    assert.equal(beyond.pagination.totalPages, 5);
    assert.equal(beyond.pagination.hasNextPage, false);
    total = '0';
    assert.equal((await get('')).pagination.totalPages, 0);
    for (const query of ['page=0', 'pageSize=101', 'page=1.2', 'from_date=2026-02-29',
        'to_date=12/31/2026', 'from_date=2026-12-02&to_date=2026-12-01']) {
        assert.equal((await get(query, 400)).success, false);
    }
});
