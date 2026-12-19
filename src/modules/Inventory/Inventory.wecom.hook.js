const stages = {
    1: '📋 Bộ phận kiểm kê đã kiểm',
    2: '📥 Bộ phận IT đã hoàn thành kiểm tra',
    3: '✅ Bộ phận kiểm kê đã xác nhận',
    4: '🏁 Bộ phận kế toán hoàn thành kiểm kê'
};

const passDot = '<font color="info">•</font>';
const notCheckDot = '<font color="warning">•</font>';
const divider = '────────────────────────';
const timeZone = 'Asia/Ho_Chi_Minh';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const calendar = new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });

function formatMessage({
    inventory_no, sheet_sta, dept_name, emp_name, it_emp_name, month, year,
    lack_count = 0, surplus_count = 0, pass_count = 0, not_check_count = 0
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

    if (sheet_sta === 2) {
        lines.push(`**Hoàn thành:** ${passDot} ${pass_count} · **Không sửa:** ${notCheckDot} ${not_check_count}`);
    }

    const nextSteps = {
        1: 'Bộ phận IT kiểm tra, xác nhận',
        2: `Bộ phận kiểm kê (${emp_name}) kiểm tra, xác nhận`,
        3: 'Bộ phận kế toán kiểm tra, xác nhận hoàn thành'
    };
    if (nextSteps[sheet_sta]) {
        lines.push(`**Bước tiếp theo:** ${nextSteps[sheet_sta]}`);
    }

    return lines.join('\n');
}

function formatFooter({ updated_at, performer_name }) {
    const date = new Date(updated_at);
    return `\n\n${divider}\n🕒 ${clock.format(date)} ${calendar.format(date)} · GT Asset\n**Người thực hiện:** ${performer_name}`;
}

// Tách danh sách dài thành nhiều tin nhắn, không bỏ sót mã thiết bị.
function formatMessages(inventory) {
    const base = formatMessage(inventory);
    const footer = formatFooter(inventory);
    if (inventory.sheet_sta !== 2) return [base + footer];

    const header = '**Danh sách thiết bị IT kiểm tra**';
    const continuation = `**Kết quả IT - Phiếu ${inventory.inventory_no}**\n**Bộ phận:** ${inventory.dept_name}\n${header}`;
    const lines = (inventory.devices || []).map(device => {
        const code = String(device.id_device ?? '').replace(/[\r\n]+/g, ' ');
        const label = device.status_it === 'pass'
            ? `${passDot} Hoàn thành`
            : device.status_it === 'not_check' ? `${notCheckDot} Không sửa` : '• Trạng thái khác';
        return `- ${code} — ${label}`;
    });
    if (!lines.length) lines.push('Không có thiết bị cần IT xử lý.');

    const messages = [];
    let current = `${base}\n\n${header}`;
    for (const line of lines) {
        if (Buffer.byteLength(`${current}\n${line}${footer}`, 'utf8') > 3800) {
            messages.push(current);
            current = continuation;
        }
        current += `\n${line}`;
    }
    messages.push(current + footer);
    return messages;
}

module.exports = async inventory => {
    const webhookUrl = process.env.WECOM_WEBHOOK_URL?.trim();
    if (!webhookUrl) return false;

    try {
        let allSent = true;
        for (const content of formatMessages(inventory)) {
            const response = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ msgtype: 'markdown', markdown: { content } }),
                signal: AbortSignal.timeout(3000),
                redirect: 'error'
            });
            if (!response.ok || (await response.json()).errcode !== 0) allSent = false;
        }
        if (allSent) return true;
    } catch {
        // The inventory has already been saved.
    }
    console.warn('WeCom notification failed for inventory', inventory.inventory_no);
    return false;
};
