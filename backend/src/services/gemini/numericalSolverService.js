const { generateWithGemini, buildContextBlock } = require('./geminiClient');

async function solveNumerical({ userId, contextMeta, ragContext, problemStatement }) {
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: Provide a Detailed Step-by-Step Numerical / Quantitative Solution.
${problemStatement ? `Problem / Topic to Solve:\n${problemStatement}\n` : 'Solve the key numerical/worked problems found in the provided document excerpts.'}
Structure your Markdown solution clearly:
1. **Given Data & Assumptions** (with units)
2. **Relevant Formulae / Theorems** (cite source document if present)
3. **Step-by-Step Calculation** (show intermediate substitutions clearly)
4. **Final Answer** (boxed/bold with exact units)
5. **Verification / Sanity Check**`;

  return generateWithGemini({
    userId,
    toolType: 'numerical_solution',
    prompt,
    temperature: 0.2
  });
}

async function solveDerivation({ userId, contextMeta, ragContext, topicPrompt }) {
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: Provide a Complete, Rigorous Step-by-Step Mathematical / Theoretical Derivation.
${topicPrompt ? `Derivation Topic / Equation:\n${topicPrompt}\n` : 'Derive the core equations, theorems, or laws found in the provided source excerpts.'}
Structure your Markdown derivation clearly:
1. **Statement & Objective** (what is being derived and its significance)
2. **Starting Principles, Laws & Assumptions** (cite source document/page if present)
3. **Symbols & Definitions**
4. **Step-by-Step Derivation** (explain the logical/mathematical transition at every step without skipping algebra)
5. **Final Derived Result** (clearly highlighted)
6. **Special Cases / Physical Interpretation**`;

  return generateWithGemini({
    userId,
    toolType: 'step_by_step_derivations',
    prompt,
    temperature: 0.2
  });
}

module.exports = { solveNumerical, solveDerivation };
