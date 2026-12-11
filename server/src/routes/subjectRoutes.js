const express = require('express');
const subjectController = require('../controllers/subjectController');
const topicController = require('../controllers/topicController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  paginationQuerySchema,
  createSubjectSchema,
  updateSubjectSchema,
} = require('../validators/examValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', validate(paginationQuerySchema, 'query'), subjectController.listSubjects);
router.post('/', validate(createSubjectSchema), subjectController.createSubject);
router.get('/:id', subjectController.getSubject);
router.get('/:id/graph', topicController.getSubjectGraph);
router.patch('/:id', validate(updateSubjectSchema), subjectController.updateSubject);
router.delete('/:id', subjectController.deleteSubject);

module.exports = router;
