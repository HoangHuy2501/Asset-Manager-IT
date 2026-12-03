const IgamentService = require('../services/Igament.service')
const ApiSuccess = require("../utils/ApiSuccess");


exports.GetCountMachineModle = async (req, res, next) => {
    try {
        const results = await IgamentService.CountMachinesModel()
        return res.json(ApiSuccess.getSelect('dashboard', results));
    } catch (error) {
        return next(error)
    }
}