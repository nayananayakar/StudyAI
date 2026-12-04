const express = require('express');
const documentController = require('../controllers/documentController');
const { authenticate } = require('../middleware/authMiddleware');
const { uploadDocumentMiddleware } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', documentController.listDocuments);
router.post('/upload', uploadDocumentMiddleware.single('file'), documentController.uploadDocument);
router.get('/:id', documentController.getDocument);
router.get('/:id/file', documentController.previewDocumentFile);
router.patch('/:id', documentController.updateDocument);
router.delete('/:id', documentController.deleteDocument);

module.exports = router;
