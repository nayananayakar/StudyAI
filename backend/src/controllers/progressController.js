const asyncHandler = require('../utils/asyncHandler');
const progressService = require('../services/progressService');

const getAnalytics = asyncHandler(async (req, res) => {
  const analytics = await progressService.getProgressDashboard(req.user.id);
  res.json({
    success: true,
    data: analytics
  });
});

module.exports = { getAnalytics };
