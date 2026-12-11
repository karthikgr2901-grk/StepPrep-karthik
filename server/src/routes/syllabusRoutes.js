const express = require('express');
const syllabusController = require('../controllers/syllabusController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { syllabusUpload } = require('../middleware/upload');
const { confirmSyllabusSchema } = require('../validators/syllabusValidators');

const router = express.Router();

router.use(requireAuth);
router.post('/parse', syllabusUpload.single('file'), syllabusController.parseSyllabus);
router.post('/confirm', validate(confirmSyllabusSchema), syllabusController.confirmSyllabus);

module.exports = router;
