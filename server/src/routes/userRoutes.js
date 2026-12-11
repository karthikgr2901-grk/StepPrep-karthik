const express = require('express');
const userController = require('../controllers/userController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { updateProfileSchema } = require('../validators/authValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/me', userController.getMe);
router.patch('/me', validate(updateProfileSchema), userController.updateMe);
router.get('/me/export', userController.exportMyData);

module.exports = router;
