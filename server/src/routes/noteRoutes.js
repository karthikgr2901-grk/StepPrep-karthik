const express = require('express');
const noteController = require('../controllers/noteController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { attachmentUpload } = require('../middleware/upload');
const { createNoteSchema, updateNoteSchema } = require('../validators/studyValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', noteController.listNotes);
router.get('/:id', noteController.getNote);
router.post('/', validate(createNoteSchema), noteController.createNote);
router.patch('/:id', validate(updateNoteSchema), noteController.updateNote);
router.delete('/:id', noteController.deleteNote);
router.post('/:id/attachments', attachmentUpload.single('file'), noteController.addAttachment);

module.exports = router;
