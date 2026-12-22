const router = require('express').Router();
const controller = require('../controllers/LogController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.get('/', verifyToken, hanyaRole('admin'), controller.read);

module.exports = router;
