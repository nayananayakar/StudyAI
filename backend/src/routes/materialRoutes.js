const express = require('express');
const materialController = require('../controllers/materialController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { updateMaterialSchema } = require('../validators/materialValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', materialController.listMaterials);
router.get('/:id', materialController.getMaterial);
router.get('/:id/pdf', materialController.downloadMaterialPdf);
router.patch('/:id', validateRequest(updateMaterialSchema), materialController.updateMaterial);
router.delete('/:id', materialController.deleteMaterial);

module.exports = router;
