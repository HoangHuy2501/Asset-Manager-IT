const DashboardService = require('../services/Dashboard.service')
const ApiSuccess = require("../utils/ApiSuccess");


exports.GetAllDeviceIT = async (req, res, next) => {
    try {
        const results = await DashboardService.GetDashboardSumDeviceIT()
        return res.json(ApiSuccess.getSelect('dashboard', results));
    } catch (error) {
        return next(error)
    }
}