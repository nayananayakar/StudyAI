export const API_BASE_URL = '/api';

export const TOKEN_STORAGE_KEY = 'studyai_jwt_token';
export const USER_STORAGE_KEY = 'studyai_user';
export const PREFS_STORAGE_KEY = 'studyai_preferences';

export const UPLOAD_LIMITS_MB = {
  pdf: 100,
  docx: 25,
  jpg: 15,
  jpeg: 15,
  png: 15
};

export const AI_TOOL_CATEGORIES = [
  {
    id: 'understand',
    label: 'Understand',
    subtitle: 'Grasp concepts quickly with concise summaries and document analysis',
    tools: ['short_summary', 'detailed_summary', 'document_analysis']
  },
  {
    id: 'prepare',
    label: 'Prepare',
    subtitle: 'Exam-focused revision notes, mark-based answers, numericals, and derivations',
    tools: [
      'revision_notes',
      'important_topics',
      'important_qa',
      'two_mark',
      'five_mark',
      'ten_mark',
      'numerical_solution',
      'step_by_step_derivations'
    ]
  },
  {
    id: 'practice',
    label: 'Practice',
    subtitle: 'Generate MCQs, take interactive quizzes, review answers, and spot weak topics',
    tools: ['mcq', 'interactive_quizzes', 'quiz_results', 'weak_topics']
  },
  {
    id: 'memorize',
    label: 'Memorize',
    subtitle: 'Active-recall flashcards, 3D card review, and spaced revision practice',
    tools: ['flashcards', 'flashcard_review', 'revision_practice']
  }
];

export const AI_TOOLS = [
  // A. Understand
  { id: 'short_summary', category: 'understand', label: 'Short Summary', desc: 'Concise 200-350 word takeaways with source citations' },
  { id: 'detailed_summary', category: 'understand', label: 'Detailed Summary', desc: 'Comprehensive section-by-section academic breakdown' },
  { id: 'document_analysis', category: 'understand', label: 'Document Analysis', desc: 'Core definitions, frameworks, exam relevance, and source gaps' },

  // B. Prepare
  { id: 'revision_notes', category: 'prepare', label: 'Revision Notes', desc: 'Structured cheat-sheet, formulas, distinctions, and checklist' },
  { id: 'important_topics', category: 'prepare', label: 'Important Topics', desc: 'High-yield exam topics ranked by conceptual weightage' },
  { id: 'important_qa', category: 'prepare', label: 'Important Questions', desc: 'Probable exam questions with structured model answers' },
  { id: 'two_mark', category: 'prepare', label: '2-Mark Answers', desc: 'Crisp short-answer definitions and formulas (2-4 sentences)' },
  { id: 'five_mark', category: 'prepare', label: '5-Mark Answers', desc: 'Structured analytical answers with 4-5 key points' },
  { id: 'ten_mark', category: 'prepare', label: '10-Mark Answers', desc: 'In-depth essay answers with subheadings, examples & conclusion' },
  { id: 'numerical_solution', category: 'prepare', label: 'Numerical Solutions', desc: 'Step-by-step calculations with given data, formulas, and units' },
  { id: 'step_by_step_derivations', category: 'prepare', label: 'Step-by-Step Derivations', desc: 'Complete mathematical & theoretical derivations without skipped steps' },

  // C. Practice
  { id: 'mcq', category: 'practice', label: 'MCQ Generator', desc: 'Auto-creates an interactive, graded multiple-choice quiz' },
  { id: 'interactive_quizzes', category: 'practice', label: 'Interactive Quizzes', desc: 'Take saved quizzes with live timer and instant grading', isPanel: true },
  { id: 'quiz_results', category: 'practice', label: 'Quiz Results & Explanations', desc: 'Review past attempts, correct answers, and explanations', isPanel: true },
  { id: 'weak_topics', category: 'practice', label: 'Weak Topic Identification', desc: 'Spot low-scoring topics and launch targeted revision', isPanel: true },

  // D. Memorize
  { id: 'flashcards', category: 'memorize', label: 'Flashcards', desc: 'Generate AI flashcard decks or add custom recall cards' },
  { id: 'flashcard_review', category: 'memorize', label: 'Flashcard Review', desc: '3D flip deck player with Easy / Difficult spaced ratings', isPanel: true },
  { id: 'revision_practice', category: 'memorize', label: 'Revision Practice', desc: 'Focus drill filtered to Difficult and unreviewed cards', isPanel: true }
];

export const AI_GENERATABLE_TOOLS = AI_TOOLS.filter((t) => !t.isPanel);

export const TOOL_LABELS = Object.fromEntries(AI_TOOLS.map((t) => [t.id, t.label]));
