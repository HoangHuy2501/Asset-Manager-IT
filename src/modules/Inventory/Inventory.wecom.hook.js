const stages = {
    1: '📋 Bộ phận kiểm kê đã kiểm',
    2: '📥 Bộ phận IT đã xác nhận',
    3: '✅ Bộ phận kiểm kê đã xác nhận',
    4: '🏁 Bộ phận kế toán hoàn thành kiểm kê'
};

const divider = '────────────────────────';
const timeZone = 'Asia/Ho_Chi_Minh';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const calendar = new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });

function formatMessage({
    inventory_no, sheet_sta, dept_name, emp_name, performer_name, it_emp_name, month, year, updated_at,
    lack_count = 0, surplus_count = 0
}) {
    const lines = [
        `**${stages[sheet_sta]}**`,
        divider,
        '',
        //`**Số phiếu:** ${inventory_no}`,
        `**Bộ phận:** ${dept_name}`,
        `**Tháng kiểm:** ${String(month).padStart(2, '0')} - ${year}`
    ];
    if (sheet_sta === 1 || sheet_sta === 2) {
        lines.push(`**Thiếu:** ${lack_count} · **Thừa:** ${surplus_count}`);
    }
    if (sheet_sta === 2 && it_emp_name) {
        lines.push(`**Người xử lý IT:** ${it_emp_name}`);
    }

    const nextSteps = {
        1: 'Bộ phận IT kiểm tra, xác nhận',
        2: `Bộ phận kiểm kê (${emp_name}) kiểm tra, xác nhận`,
        3: 'Bộ phận kế toán kiểm tra, xác nhận hoàn thành'
    };
    if (nextSteps[sheet_sta]) {
        lines.push(`**Bước tiếp theo:** ${nextSteps[sheet_sta]}`);
    }

    const date = new Date(updated_at);
    lines.push('', divider, `🕒 ${clock.format(date)} ${calendar.format(date)} · GT Asset`);
    lines.push(`**Người thực hiện:** ${performer_name}`);
    return lines.join('\n');
}

module.exports = async inventory => {
    const webhookUrl = process.env.WECOM_WEBHOOK_URL?.trim();
    if (!webhookUrl) return false;

    try {
        const content = formatMessage(inventory);
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ msgtype: 'markdown', markdown: { content } }),
            signal: AbortSignal.timeout(3000),
            redirect: 'error'
        });
        if (response.ok && (await response.json()).errcode === 0) return true;
    } catch {
        // The inventory has already been saved.
    }
    console.warn('WeCom notification failed for inventory', inventory.inventory_no);
    return false;
};
