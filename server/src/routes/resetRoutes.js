const express = require('express');
const resetController = require('../controllers/resetController');
const requireAuth = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.get('/preview', resetController.preview);
router.get('/backup', resetController.backup);
router.post('/', resetController.apply);
router.post('/undo', resetController.undo);

module.exports = router;
