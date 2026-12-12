const express = require('express');
const controller = require('../controllers/timetableController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { importSchema, undoSchema } = require('../validators/timetableValidators');

const router = express.Router();

router.use(requireAuth);
router.post('/parse', controller.uploadTimetableFile, controller.parseTimetable);
router.get('/jobs/:id', controller.getJob);
router.delete('/jobs/:id', controller.cancelJob);
router.post('/import', validate(importSchema), controller.importTimetable);
router.post('/undo', validate(undoSchema), controller.undoImport);

module.exports = router;
