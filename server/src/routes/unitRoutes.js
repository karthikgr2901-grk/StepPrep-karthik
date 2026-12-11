const express = require('express');
const unitController = require('../controllers/unitController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createUnitSchema, updateUnitSchema } = require('../validators/syllabusValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', unitController.listUnits);
router.post('/', validate(createUnitSchema), unitController.createUnit);
router.patch('/:id', validate(updateUnitSchema), unitController.updateUnit);
router.delete('/:id', unitController.deleteUnit);

module.exports = router;
