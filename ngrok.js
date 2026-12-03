const ngrok = require("@ngrok/ngrok");

function startNgrok(port) {
    const domain = process.env.NGROK_DOMAIN?.trim();

    return ngrok.forward({
        addr: `127.0.0.1:${port}`,
        authtoken: process.env.NGROK_AUTHTOKEN.trim(),
        ...(domain ? { domain } : {}),
    });
}

module.exports = { startNgrok };
