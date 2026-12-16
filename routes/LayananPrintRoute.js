const router = require('express').Router();
const c = require('../controllers/LayananPrintController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.get('/', verifyToken, c.getAll);
router.get('/:id', verifyToken, c.getById);

router.post('/', verifyToken, hanyaRole('admin'), c.create);
router.put('/:id', verifyToken, hanyaRole('admin'), c.update);
router.delete('/:id', verifyToken, hanyaRole('admin'), c.remove);

module.exports = router;
