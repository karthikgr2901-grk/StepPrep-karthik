const express = require('express');
const authController = require('../controllers/authController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimit');
const {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  deleteAccountSchema,
} = require('../validators/authValidators');

const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/logout', authController.logout);
router.post('/refresh', authLimiter, authController.refresh);
router.get('/me', requireAuth, authController.me);
router.patch('/password', requireAuth, validate(changePasswordSchema), authController.changePassword);
router.delete('/account', requireAuth, validate(deleteAccountSchema), authController.deleteAccount);

module.exports = router;
