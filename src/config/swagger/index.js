const express = require("express");
const path = require("node:path");
const swaggerUi = require("swagger-ui-express");

const router = express.Router();

router.get("/openapi.yaml", (req, res) => {
    res.sendFile(path.join(__dirname, "openapi.yaml"));
});

router.use("/", swaggerUi.serve, swaggerUi.setup(null, {
    customSiteTitle: "Asset Manager IT API",
    swaggerOptions: {
        url: "/api-docs/openapi.yaml",
        validatorUrl: null
    }
}));

module.exports = router;
