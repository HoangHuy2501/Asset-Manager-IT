const test = require('node:test');
const assert = require('node:assert/strict');

// Stub only database-facing modules; exercise the real service and WeCom formatter.
const repoPath = require.resolve('../src/modules/Inventory/Inventory.repository');
const authPath = require.resolve('../src/modules/Auth/Auth.repository');
const repo = {};
const auth = {};
require.cache[repoPath] = { id: repoPath, filename: repoPath, loaded: true, exports: repo };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: auth };
const service = require('../src/modules/Inventory/Inventory.service');
const notify = require('../src/modules/Inventory/Inventory.wecom.hook');

test('IT completion reports unchanged item statuses and rejects unauthorized or duplicate requests', async t => {
    let allowed = false;
    let saved = false;
    let calls = 0;
    let messages = [];
    const devices = [
        { id: 1, id_device: 'IT0001', status: 'lack', status_it: 'pass' },
        { id: 2, id_device: '9150002', status: 'surplus', status_it: 'not_check' }
    ];
    auth.isIT = async () => allowed;
    auth.getEmployee = async () => ({ emp_name: 'IT Tester' });
    repo.CompleteITInventory = async id => {
        calls++;
        if (id === 99) throw Object.assign(new Error(), { number: 51121 });
        if (saved) throw Object.assign(new Error(), { number: 51122 });
        saved = true;
        return { inventory: { dept_name: 'Kế toán', emp_name: 'Người kiểm kê', month: 12, year: 2026,
            updated_at: '2026-12-18T06:00:00Z' }, devices };
    };
    const previous = process.env.WECOM_WEBHOOK_URL;
    process.env.WECOM_WEBHOOK_URL = 'https://example.invalid/wecom';
    t.after(() => {
        if (previous === undefined) delete process.env.WECOM_WEBHOOK_URL;
        else process.env.WECOM_WEBHOOK_URL = previous;
    });
    t.mock.method(global, 'fetch', async (url, options) => {
        assert.equal(saved, true);
        messages.push(JSON.parse(options.body).markdown.content);
        return { ok: true, json: async () => ({ errcode: 0 }) };
    });
    await assert.rejects(service.CompleteITInventory('user', '1'), { status: 403 });
    assert.equal(calls, 0);
    allowed = true;
    await assert.rejects(service.CompleteITInventory('user', 'invalid'), { status: 400 });
    await assert.rejects(service.CompleteITInventory('user', '99'), { status: 404 });
    const result = await service.CompleteITInventory('user', '1');
    assert.equal(result.sheet_sta, 2);
    assert.equal(result.pass_count, 1);
    assert.equal(result.not_check_count, 1);
    assert.deepEqual(result.devices, devices);
    assert.equal(result.wecom_notified, true);
    assert.match(messages[0], /Kế toán/);
    assert.match(messages[0], /IT Tester/);
    assert.match(messages[0], /Người kiểm kê/);
    assert.match(messages[0], /IT0001 — 🟢 Hoàn thành/);
    assert.match(messages[0], /9150002 — 🔴 Không sửa/);
    await assert.rejects(service.CompleteITInventory('user', '1'), { status: 409 });
    assert.equal(messages.length, 1);

    // Long lists are split without dropping items.
    const longDevices = Array.from({ length: 250 }, (_, i) => ({
        id_device: 'IT' + String(i).padStart(6, '0'), status_it: 'pass'
    }));
    messages = [];
    assert.equal(await notify({ inventory_no: 1, sheet_sta: 2, dept_name: 'Kế toán',
        emp_name: 'Người kiểm kê', performer_name: 'IT Tester', month: 12, year: 2026,
        updated_at: '2026-12-18T06:00:00Z', devices: longDevices, pass_count: longDevices.length }), true);
    assert.ok(messages.length > 1);
    assert.ok(messages.every(message => Buffer.byteLength(message, 'utf8') <= 3800));
    for (const device of longDevices) assert.ok(messages.some(message => message.includes(device.id_device + ' —')));

    // A failed notification must not undo completion.
    saved = false;
    global.fetch = async () => ({ ok: false });
    const failedNotification = await service.CompleteITInventory('user', '2');
    assert.equal(failedNotification.sheet_sta, 2);
    assert.equal(failedNotification.wecom_notified, false);
    assert.equal(saved, true);
});
