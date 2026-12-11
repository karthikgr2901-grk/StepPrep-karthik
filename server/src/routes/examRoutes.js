const express = require('express');
const examController = require('../controllers/examController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  paginationQuerySchema,
  createExamSchema,
  updateExamSchema,
} = require('../validators/examValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', validate(paginationQuerySchema, 'query'), examController.listExams);
router.post('/', validate(createExamSchema), examController.createExam);
router.get('/:id', examController.getExam);
router.patch('/:id', validate(updateExamSchema), examController.updateExam);
router.delete('/:id', examController.deleteExam);

module.exports = router;
