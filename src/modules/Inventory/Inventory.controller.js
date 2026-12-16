const InventoryService = require('./Inventory.service');
const InventoryRepository = require('./Inventory.repository');
const AuthRepository = require('../Auth/Auth.repository');
const ApiError = require('../../utils/ApiError');
const ApiSuccess = require('../../utils/ApiSuccess');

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

exports.CloseInventory = async (req, res) => {
    const result = await InventoryService.CloseInventory(req.user.user_no, req.params.inventory_no, req.body);
    return res.json(ApiSuccess.updated('Đã chốt phiếu kiểm kê', result));
};

exports.GetPendingITInventory = async (req, res) => {
    const rows = await InventoryService.GetPendingITInventory(req.user.user_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Danh sách phiếu chờ IT xác nhận', rows));
};

exports.GetPendingITInventoryDetails = async (req, res) => {
    const rows = await InventoryService.GetPendingITInventoryDetails(req.user.user_no, req.params.inventory_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Chi tiết phiếu chờ IT xác nhận', rows));
};

exports.CountPendingITInventory = async (req, res) => {
    const total = await InventoryService.CountPendingITInventory(req.user.user_no);
    res.set('Cache-Control', 'no-store');
    return res.json(ApiSuccess.getSelect('Số phiếu chờ IT xác nhận', { total }));
};
