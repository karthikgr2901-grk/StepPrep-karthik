const express = require('express');
const topicController = require('../controllers/topicController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createTopicSchema,
  updateTopicSchema,
  bulkStatusSchema,
  prerequisitesSchema,
} = require('../validators/syllabusValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', topicController.listTopics);
router.post('/', validate(createTopicSchema), topicController.createTopic);
router.patch('/bulk-status', validate(bulkStatusSchema), topicController.bulkUpdateStatus);
router.patch('/:id', validate(updateTopicSchema), topicController.updateTopic);
router.delete('/:id', topicController.deleteTopic);
router.put('/:id/prerequisites', validate(prerequisitesSchema), topicController.updatePrerequisites);

module.exports = router;
