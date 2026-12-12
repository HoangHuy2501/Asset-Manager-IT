
const DashboardRepository = require('../repository/Dashboard.repository')
class DashboardService {
    async GetDashboardSumDeviceIT() {
        try {
            const [SumDevice, SumActive, SumObsoleteEquipment, SumWaitObsoleteEquipment] = await Promise.all([
                DashboardRepository.GetSumDeviceIT(),
                DashboardRepository.GetSumDeviceITActive(),
                DashboardRepository.GetSumDeviceITObsoleteEquipment(),
                DashboardRepository.GetSumDeviceITWaitObsoleteEquipment()
            ])

            return {
                SumDevice: SumDevice?.[0]?.total,
                SumActive: SumActive?.[0]?.total,
                SumObsoleteEquipment: SumObsoleteEquipment?.[0]?.total,
                SumWaitObsoleteEquipment: SumWaitObsoleteEquipment?.[0]?.total,
            }
        } catch (error) {
            throw error
        }
    }
}
module.exports = new DashboardService()