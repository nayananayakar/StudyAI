const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const materialModel = require('../models/materialModel');
const materialService = require('../services/materialService');

const listMaterials = asyncHandler(async (req, res) => {
  const materials = await materialModel.listByUser(req.user.id, {
    courseId: req.query.courseId,
    subjectId: req.query.subjectId,
    moduleId: req.query.moduleId,
    topicId: req.query.topicId,
    toolType: req.query.toolType,
    search: req.query.search,
    libraryOnly: req.query.libraryOnly === 'true',
    limit: req.query.limit
  });
  res.json({ success: true, data: { materials } });
});

const getMaterial = asyncHandler(async (req, res) => {
  const material = await materialModel.findByIdForUser(Number(req.params.id), req.user.id);
  if (!material) throw new ApiError(404, 'Study material not found.', 'NOT_FOUND');
  res.json({ success: true, data: { material } });
});

const updateMaterial = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await materialModel.findByIdForUser(id, req.user.id);
  if (!existing) throw new ApiError(404, 'Study material not found.', 'NOT_FOUND');

  const material = await materialModel.updateMaterial(id, req.user.id, req.body);
  res.json({ success: true, message: 'Material updated.', data: { material } });
});

const deleteMaterial = asyncHandler(async (req, res) => {
  const deleted = await materialModel.deleteMaterial(Number(req.params.id), req.user.id);
  if (!deleted) throw new ApiError(404, 'Study material not found.', 'NOT_FOUND');
  res.json({ success: true, message: 'Material deleted.' });
});

const downloadMaterialPdf = asyncHandler(async (req, res) => {
  const { buffer, material } = await materialService.exportMaterialAsPdf(Number(req.params.id), req.user.id);
  const safeName = (material.title || 'study-material').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
  res.send(buffer);
});

module.exports = {
  listMaterials,
  getMaterial,
  updateMaterial,
  deleteMaterial,
  downloadMaterialPdf
};
