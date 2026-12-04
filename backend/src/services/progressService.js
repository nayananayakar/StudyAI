const progressModel = require('../models/progressModel');

async function getProgressDashboard(userId) {
  const analytics = await progressModel.getAnalyticsForUser(userId);

  const courses = analytics.courseStats.map((c) => {
    const total = Number(c.total_topics || 0);
    const completed = Number(c.completed_topics || 0);
    return {
      ...c,
      total_topics: total,
      completed_topics: completed,
      completion_percentage: total > 0 ? Math.round((completed / total) * 100) : 0
    };
  });

  const subjects = analytics.subjectStats.map((s) => {
    const total = Number(s.total_topics || 0);
    const completed = Number(s.completed_topics || 0);
    return {
      ...s,
      total_topics: total,
      completed_topics: completed,
      completion_percentage: total > 0 ? Math.round((completed / total) * 100) : 0
    };
  });

  const totalTopics = Number(analytics.topicSummary.total_topics || 0);
  const completedTopics = Number(analytics.topicSummary.completed_topics || 0);
  const overallCompletion = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  const avgQuizScore = analytics.quizTrend.length > 0
    ? Number((
        analytics.quizTrend.reduce((acc, q) => acc + Number(q.score_percentage || 0), 0) /
        analytics.quizTrend.length
      ).toFixed(1))
    : 0;

  return {
    overview: {
      totalCourses: courses.length,
      totalTopics,
      completedTopics,
      pendingTopics: Number(analytics.topicSummary.pending_topics || 0) + Number(analytics.topicSummary.in_progress_topics || 0),
      needsRevisionTopics: Number(analytics.topicSummary.needs_revision_topics || 0),
      overallCompletion,
      averageQuizScore: avgQuizScore,
      totalQuizAttempts: analytics.quizTrend.length
    },
    courses,
    subjects,
    quizTrend: analytics.quizTrend,
    weakTopics: analytics.weakTopics,
    taskActivity: analytics.taskActivity,
    recentMaterials: analytics.recentMaterials,
    recentDocuments: analytics.recentDocuments
  };
}

module.exports = {
  getProgressDashboard
};
