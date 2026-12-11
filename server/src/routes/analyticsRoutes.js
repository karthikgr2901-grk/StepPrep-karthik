const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const requireAuth = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.get('/overview', analyticsController.getOverview);
router.get('/scores', analyticsController.getScores);
router.get('/topics', analyticsController.getTopicsAnalytics);
router.get('/time', analyticsController.getTimeAnalytics);
router.get('/readiness', analyticsController.getReadiness);

module.exports = router;
