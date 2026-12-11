const express = require('express');
const sessionController = require('../controllers/sessionController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  sessionsQuerySchema,
  patchSessionSchema,
  completeSessionSchema,
} = require('../validators/planValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', validate(sessionsQuerySchema, 'query'), sessionController.listSessions);
router.patch('/:id', validate(patchSessionSchema), sessionController.patchSession);
router.post('/:id/complete', validate(completeSessionSchema), sessionController.completeSession);

module.exports = router;
