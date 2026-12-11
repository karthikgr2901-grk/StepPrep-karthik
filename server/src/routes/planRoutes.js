const express = require('express');
const planController = require('../controllers/planController');
const exportController = require('../controllers/exportController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { generatePlanSchema } = require('../validators/planValidators');
const { extraRevisionSchema } = require('../validators/studyValidators');

const router = express.Router();

router.use(requireAuth);
router.post('/generate', validate(generatePlanSchema), planController.generatePlan);
router.get('/active', planController.getActivePlan);
router.post('/reschedule', planController.rescheduleActivePlan);
router.get('/at-risk', planController.getAtRiskReport);
router.post('/extra-revision', validate(extraRevisionSchema), planController.addExtraRevision);
router.get('/export.pdf', exportController.exportPlanPdf);

module.exports = router;
