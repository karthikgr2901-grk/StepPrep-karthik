const express = require('express');
const testController = require('../controllers/testController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createTestSchema, updateTestSchema } = require('../validators/testValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', testController.listTests);
router.post('/', validate(createTestSchema), testController.createTest);
router.patch('/:id', validate(updateTestSchema), testController.updateTest);
router.delete('/:id', testController.deleteTest);

module.exports = router;
