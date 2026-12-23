const router = require('express').Router();
const c = require('../controllers/PesananPrintController');
const admin = require('../controllers/PesananAdminController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');
const { uploadBerkasPesanan, uploadBuktiPembayaran, batasTotalUpload } = require('../middlewares/uploadPesanan');

router.get('/', verifyToken, c.getAll);
router.get('/:id', verifyToken, c.getById);
router.get('/:id/berkas/:fileId', verifyToken, c.unduhFile);
router.get('/:id/bukti-pembayaran', verifyToken, c.unduhFile);

router.post('/analisis-halaman', verifyToken, hanyaRole('user', 'admin', 'pegawai'), uploadBerkasPesanan, batasTotalUpload, c.analisisHalaman);
router.post('/', verifyToken, hanyaRole('user', 'admin'), uploadBerkasPesanan, batasTotalUpload, c.create);
router.post('/offline', verifyToken, hanyaRole('admin', 'pegawai'), uploadBerkasPesanan, batasTotalUpload, admin.createOffline);
router.post('/:id/bukti-pembayaran', verifyToken, hanyaRole('user'), c.aksesPesanan, uploadBuktiPembayaran, batasTotalUpload, c.uploadBuktiPembayaran);
router.put('/:id/pembayaran', verifyToken, hanyaRole('admin', 'pegawai'), admin.updatePembayaran);
router.put('/:id/status', verifyToken, hanyaRole('admin', 'pegawai'), admin.updateStatus);
router.patch('/:id', verifyToken, hanyaRole('admin'), admin.updateDetails);

router.delete('/:id', verifyToken, hanyaRole('admin'), admin.remove);

module.exports = router;
