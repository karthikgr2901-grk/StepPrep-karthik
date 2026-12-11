const express = require('express');
const flashcardController = require('../controllers/flashcardController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createFlashcardSchema,
  updateFlashcardSchema,
  reviewFlashcardSchema,
} = require('../validators/studyValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', flashcardController.listFlashcards);
router.post('/', validate(createFlashcardSchema), flashcardController.createFlashcard);
router.patch('/:id', validate(updateFlashcardSchema), flashcardController.updateFlashcard);
router.post('/:id/review', validate(reviewFlashcardSchema), flashcardController.reviewFlashcard);
router.delete('/:id', flashcardController.deleteFlashcard);

module.exports = router;
