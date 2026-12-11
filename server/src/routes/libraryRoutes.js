const express = require('express');
const controller = require('../controllers/libraryController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { addLinkSchema, updateItemSchema } = require('../validators/libraryValidators');

const router = express.Router();

router.use(requireAuth);
router.get('/', controller.listItems);
router.get('/storage', controller.storageInfo);
router.post('/upload', controller.uploadSingle, controller.uploadItem);
router.post('/link', validate(addLinkSchema), controller.addLink);
router.get('/:id/file', controller.fileItem);
router.get('/:id/preview', controller.previewItem);
router.patch('/:id', validate(updateItemSchema), controller.updateItem);
router.delete('/:id', controller.deleteItem);

module.exports = router;
