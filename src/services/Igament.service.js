const IgamentRepository = require('../repository/Igament.repository')

class IgamentService {
    // dashboad card count báo phế máy trong igament
    async CountMachinesModel() {
        try {
            const [CountMachinesModel, CountMachinesModelScrap] = await Promise.all([
                IgamentRepository.MachinesModel(),
                IgamentRepository.MachinesModelScrap()
            ])
            const CountMachines = CountMachinesModel.reduce(
                (total, item) => total + Number(item.NumberActive),
                0
            );
            return [{
                Total_Active: CountMachines,
                Total_Disposed: CountMachinesModelScrap?.[0]?.Total_Disposed,
                Total_In_WHS: 0
            }]
        } catch (error) {
            throw error
        }
    }
}
module.exports = new IgamentService()