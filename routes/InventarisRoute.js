const router = require('express').Router();
const c = require('../controllers/InventarisController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.use(verifyToken, hanyaRole('admin'));
router.get('/', c.list);
router.post('/dummy', c.createDemo);
router.post('/', c.create);
router.put('/:id', c.update);
router.delete('/:id', c.remove);

module.exports = router;
