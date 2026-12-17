const router = require('express').Router();
const c = require('../controllers/authController');
const verifyToken = require('../middlewares/verifyToken');

router.post('/register', c.register);
router.post('/register/verify', c.verifyRegister);
router.post('/register/resend', c.resendRegisterOtp);
router.post('/login', c.login);
router.get('/me', verifyToken, c.me);

module.exports = router;
