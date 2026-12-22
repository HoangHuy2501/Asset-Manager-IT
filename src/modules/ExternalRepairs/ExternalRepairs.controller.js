const { Promise } = require('mssql');
const ApiError = require('../../utils/ApiError');
const ApiSuccess = require('../../utils/ApiSuccess');
const ExternalRepairsRepository = require('./ExternalRepairs.repository')
// đếm tổng cho dashboard sửa chữa ngoài
exports.GetCountDashboardExternalRepairs = async (req, res, next) => {
    try {
        const [CountGatePass, CountRepairRequestForm] = await Promise.all([
            ExternalRepairsRepository.CountGatePass(),
            ExternalRepairsRepository.CountRepairRequestForm()
        ])
        const result = {
            CountGatePass: CountGatePass?.[0]?.CountGatePass,
            CountRepairRequestForm: CountRepairRequestForm?.[0]?.CountRepairRequestForm
        }
        return res.json(ApiSuccess.getSelect('list inventory', result));
    } catch (error) {
        return next(error)
    }
}