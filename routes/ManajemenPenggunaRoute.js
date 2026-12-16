const router = require('express').Router();
const c = require('../controllers/ManajemenPenggunaController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.use(verifyToken, hanyaRole('admin'));
router.get('/pelanggan', c.listCustomers);
router.post('/pelanggan', c.createCustomer);
router.put('/pelanggan/:id', c.updateCustomer);
router.delete('/pelanggan/:id', c.removeCustomer);
router.get('/pegawai', c.listEmployees);
router.post('/pegawai', c.createEmployee);
router.put('/pegawai/:id', c.updateEmployee);
router.delete('/pegawai/:id', c.removeEmployee);

module.exports = router;
