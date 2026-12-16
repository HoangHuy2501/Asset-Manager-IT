module.exports = async ({ inventory_no, dept_no, user_no, result, fail_count }) => {
    const webhookUrl = process.env.WECOM_WEBHOOK_URL?.trim();
    if (!webhookUrl) return false;

    const content = [
        `Đã chốt phiếu kiểm kê #${inventory_no}`,
        `Phòng ban: ${dept_no}`,
        `Người chốt: ${user_no}`,
        `Kết quả: ${result.toUpperCase()}`,
        `Số thiết bị lỗi: ${fail_count}`
    ].join('\n');

    try {
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ msgtype: 'text', text: { content } }),
            signal: AbortSignal.timeout(3000),
            redirect: 'error'
        });
        if (response.ok && (await response.json()).errcode === 0) return true;
    } catch {
        // The inventory has already been saved.
    }
    console.warn('WeCom notification failed for inventory', inventory_no);
    return false;
};
