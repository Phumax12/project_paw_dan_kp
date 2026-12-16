const router = require('express').Router();
const c = require('../controllers/TarifPrintController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.get('/', verifyToken, c.get);
router.put('/', verifyToken, hanyaRole('admin'), c.update);
router.post('/layanan', verifyToken, hanyaRole('admin'), c.createService);
router.put('/layanan/:kode', verifyToken, hanyaRole('admin'), c.updateService);
router.delete('/layanan/:kode', verifyToken, hanyaRole('admin'), c.removeService);

module.exports = router;
