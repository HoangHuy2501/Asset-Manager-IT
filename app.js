
require("dotenv").config();

const express = require("express");
const swaggerRouter = require("./src/config/swagger");
const cors = require("cors");
const logger = require("morgan");
const { once } = require("node:events");
const database = require("./src/config/connectData");
// Routers
var DashboardRouter = require('./src/routes/Dashboard.router')
var IgamentRouter = require('./src/routes/Igament.router')
var DepartmentRouter = require('./src/routes/Department.router')
var InventoryRouter = require('./src/routes/Inventory.router')
var AuthRouter = require('./src/routes/Auth.router')
var PermissionRouter = require('./src/routes/Permission.router')
var ExternalRepairsRouter = require('./src/routes/ExternalRepairs.router')
var WarehouseRouter = require('./src/routes/Warehousing.router')
// ------------------------------------------------------------------
const app = express();
const PORT = Number(process.env.PORT || 3000);
const useNgrok = process.argv.includes("--ngrok");
// Cấu hình proxy khi chạy Ngrok trên máy local
if (useNgrok) {
    app.set("trust proxy", "loopback");
}
// Middleware
app.use(cors());
app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use("/api-docs", swaggerRouter);
// api
app.use('/api/Permission', PermissionRouter);
app.use('/api/auth', AuthRouter);
app.use('/api', DashboardRouter);
app.use('/api/Igament', IgamentRouter)
app.use('/api/Department', DepartmentRouter)
app.use('/api/Inventory', InventoryRouter)
app.use('/api/external/repairs', ExternalRepairsRouter)
app.use('/api/warehouse', WarehouseRouter)
// Start Server
async function startServer() {
    try {
        if (useNgrok && !process.env.NGROK_AUTHTOKEN?.trim()) {
            throw new Error("Missing NGROK_AUTHTOKEN in .env");
        }

        await database.getPool();

        console.log("✅ SQL Server connected successfully");

        const server = useNgrok ? app.listen(PORT, "127.0.0.1") : app.listen(PORT);
        await once(server, "listening");

        const { port } = server.address();
        const host = useNgrok ? "127.0.0.1" : "localhost";
        console.log(`🚀 Server running at http://${host}:${port}`);

        console.log(`Swagger: http://${host}:${port}/api-docs/`);

        if (useNgrok) {
            const { startNgrok } = require("./ngrok");
            const listener = await startNgrok(port);
            console.log(`Public: ${listener.url()}`);
            console.log(`Swagger: ${new URL("/api-docs/", listener.url()).href}`);

            let shuttingDown = false;
            async function shutdown() {
                if (shuttingDown) return;
                shuttingDown = true;
                try {
                    try {
                        await listener.close();
                    } finally {
                        await new Promise((resolve) => server.close(resolve));
                        await database.closePool();
                    }
                } catch (error) {
                    console.error("Shutdown failed:", error.message);
                    process.exitCode = 1;
                }
            }

            process.once("SIGINT", shutdown);
            process.once("SIGTERM", shutdown);
        }

    } catch (error) {
        console.error("❌ Startup failed:", error.message);
        process.exit(1);
    }
}

startServer();

module.exports = app;
