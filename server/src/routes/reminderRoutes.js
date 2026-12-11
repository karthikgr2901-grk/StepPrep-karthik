const express = require('express');
const controller = require('../controllers/reminderController');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);
router.get('/', controller.listReminders);

module.exports = router;
