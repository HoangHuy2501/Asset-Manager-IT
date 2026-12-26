const InventoryService = require('./Inventory.service');
const InventoryRepository = require('./Inventory.repository');
const AuthRepository = require('../Auth/Auth.repository');
const ApiError = require('../../utils/ApiError');
const ApiSuccess = require('../../utils/ApiSuccess');
// lấy danh sách phiếu kiểm kê
exports.GetListInventory = async (req, res, next) => {
    try {
        const employee = await AuthRepository.getEmployee(req.user.user_no);
        const employeeDept = employee?.dept_no?.trim();
        if (!employeeDept) {
            throw ApiError.Forbidden('Tài khoản chưa có phòng ban');
        }

        const { dept_no, month, year } = req.query;
        const department = employeeDept.toUpperCase() === 'DO0005' ? dept_no : employeeDept;
        const results = await InventoryRepository.GetListInventory(department, month, year);
        return res.json(ApiSuccess.getSelect('list inventory', results));
    } catch (error) {
        return next(error);
    }
};
// tạo phiếu kiểm kê
exports.CreateInventory = async (req, res) => {
    const inventory = await InventoryService.CreateInventory(req.user.user_no, req.body);
    return res.status(201).json(ApiSuccess.created('Đã tạo phiếu kiểm kê', inventory));
};

// lấy danh sách thiết bị
exports.GetListInventoryDevice = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const results = await InventoryService.GetListInventoryDevice(req.query.search);
    return res.json(ApiSuccess.getSelect('list inventory device', results));
};
// chốt phiếu kiểm kê sheet_sta=1
exports.CloseInventory = async (req, res) => {
    const result = await InventoryService.CloseInventory(req.user.user_no, req.params.inventory_no, req.body);
    return res.json(ApiSuccess.updated('Đã chốt phiếu kiểm kê', result));
};
// lấy danh sách phiếu chờ IT xác nhận
exports.GetPendingITInventory = async (req, res) => {
    const rows = await InventoryService.GetPendingITInventory(req.user.user_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Danh sách phiếu chờ IT xác nhận', rows));
};
// lấy chi tiết phiếu chờ IT xác nhận
exports.GetPendingITInventoryDetails = async (req, res) => {
    const rows = await InventoryService.GetPendingITInventoryDetails(req.user.user_no, req.params.inventory_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Chi tiết phiếu chờ IT xác nhận', rows));
};
// đếm số phiếu chờ IT xác nhận
exports.CountPendingITInventory = async (req, res) => {
    const total = await InventoryService.CountPendingITInventory(req.user.user_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Số phiếu chờ IT xác nhận', { total }));
};
// IT cập nhật thiết bị và xác nhận dòng kiểm kê
exports.UpdateITFailureDevice = async (req, res) => {
    const data = await InventoryService.UpdateITFailureDevice(req.user.user_no, req.params.id, req.body);
    return res.json(ApiSuccess.updated('Đã cập nhật thiết bị và xác nhận dòng kiểm kê', data));
};


// IT hoàn thành kiểm tra bộ phận (sheet_sta = 2)
exports.CompleteITInventory = async (req, res) => {
    const result = await InventoryService.CompleteITInventory(req.user.user_no, req.params.inventory_no);
    return res.json(ApiSuccess.updated('IT đã hoàn thành kiểm tra phiếu kiểm kê', result));
};

// bộ phận xác nhận phiếu kiểm kê (sheet_sta = 3)
exports.ConfirmDeptInventorySheet_sta3 = async (req, res) => {
    const result = await InventoryService.ConfirmInventory(req.user.user_no, req.params.inventory_no);
    return res.json(ApiSuccess.updated('Bộ phận đã xác nhận phiếu kiểm kê', result));
};

// Trả danh sách dòng thiếu hoặc thừa của phiếu đang chờ bộ phận xác nhận.
exports.GetPendingDepartmentInventory = async (req, res) => {
    const rows = await InventoryService.GetPendingDepartmentInventory(req.user.user_no, req.query.inventory_no, req.query.dept_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Danh sách thiết bị thiếu hoặc thừa chờ bộ phận xác nhận', rows));
};

// Trả danh sách phiếu bộ phận đã xác nhận và tổng số phiếu.
exports.GetDepartmentConfirmedInventory = async (req, res) => {
    const data = await InventoryService.GetDepartmentConfirmedInventory();
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Danh sách phiếu bộ phận đã xác nhận', data));
};

// Xác nhận hoàn thành phiếu kiểm kê theo yêu cầu của kế toán.
exports.ConfirmAccountingInventory = async (req, res) => {
    const data = await InventoryService.ConfirmAccountingInventory(req.user.user_no, req.params.inventory_no);
    return res.json(ApiSuccess.updated('Kế toán đã hoàn thành kiểm kê', data));
};

// Thêm một phòng ban kiểm kê cho tài khoản.
exports.CreateDepartmentAssignment = async (req, res) => {
    const data = await InventoryService.CreateDepartmentAssignment(req.user.user_no, req.body);
    return res.status(201).json(ApiSuccess.created('Đã gán phòng ban kiểm kê', data));
};

// Xóa một phân công kiểm kê theo ID.
exports.DeleteDepartmentAssignment = async (req, res) => {
    await InventoryService.DeleteDepartmentAssignment(req.user.user_no, req.params.id);
    return res.json(ApiSuccess.deleted('Đã xóa phân công kiểm kê'));
};

// Trả các phòng ban kiểm kê đã gán cho tài khoản.
exports.ListDepartmentAssignments = async (req, res) => {
    const data = await InventoryService.ListDepartmentAssignments(req.user.user_no, req.params.user_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Danh sách phòng ban kiểm kê', data));
};
