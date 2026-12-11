const express = require('express');
const testController = require('../controllers/testController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createQuestionLogSchema, updateQuestionLogSchema } = require('../validators/testValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', testController.listQuestions);
router.post('/', validate(createQuestionLogSchema), testController.createQuestion);
router.patch('/:id', validate(updateQuestionLogSchema), testController.updateQuestion);
router.delete('/:id', testController.deleteQuestion);

module.exports = router;
