// Splits Gemini's feedback text into the four sections the UI renders.

export interface ParsedFeedback {
  strengths?: string[];
  improvements?: string[];
  missing?: string[];
  frameworks?: string[];
}

const SECTION_HEADING =
  /^(?:STRENGTHS?|AREAS?\s+FOR\s+IMPROVEMENT|MISSING\s+CONSIDERATIONS?|FRAMEWORK\s+SUGGESTIONS?)$/i;

function extractBulletPoints(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[\*\-\•]\s+/.test(line) || /^\d+\.\s+/.test(line) || /^\*\*[^*]+\*\*/.test(line))
    .map((line) =>
      line
        .replace(/^[\*\-\•]\s+/, '')
        .replace(/^\d+\.\s+/, '')
        .replace(/^\*\*([^*]+)\*\*:?\s*/, '$1: ')
        .replace(/\*\*/g, '')
        .trim()
    )
    .filter((line) => line.length > 0 && !SECTION_HEADING.test(line));
}

const BUCKETS: (keyof ParsedFeedback)[] = ['strengths', 'improvements', 'missing', 'frameworks'];

/**
 * Returns the four buckets for a stored feedback doc, re-parsing the raw text for
 * older docs whose buckets were never filled in properly.
 */
export function normalizeFeedback(feedback: ParsedFeedback & { content?: string }): ParsedFeedback {
  const stored = BUCKETS.every((k) => (feedback[k]?.length ?? 0) > 0 && feedback[k]![0] !== 'STRENGTHS');
  if (stored || !feedback.content) return feedback;
  return { ...feedback, ...parseFeedbackContent(feedback.content) };
}

/** True when all four buckets have at least one point. */
export function isFeedbackComplete(feedback: ParsedFeedback & { content?: string }): boolean {
  const normalized = normalizeFeedback(feedback);
  return BUCKETS.every((k) => (normalized[k]?.length ?? 0) > 0);
}

export function parseFeedbackContent(content: string): ParsedFeedback {
  const result: ParsedFeedback = {};

  const strengths = content.match(/(?:###\s*)?(?:1\.\s*)?STRENGTHS?\s*\*?\*?[\s\S]*?(?=(?:###\s*)?(?:2\.|###\s*2\.|$))/i);
  if (strengths) result.strengths = extractBulletPoints(strengths[0]);

  const improvements = content.match(/(?:###\s*)?(?:2\.\s*)?AREAS?\s+FOR\s+IMPROVEMENT[\s\S]*?(?=(?:###\s*)?(?:3\.|###\s*3\.|$))/i);
  if (improvements) result.improvements = extractBulletPoints(improvements[0]);

  const missing = content.match(/(?:###\s*)?(?:3\.\s*)?MISSING\s+CONSIDERATIONS?[\s\S]*?(?=(?:###\s*)?(?:4\.|###\s*4\.|$))/i);
  if (missing) result.missing = extractBulletPoints(missing[0]);

  const frameworks = content.match(/(?:###\s*)?(?:4\.\s*)?FRAMEWORK\s+SUGGESTIONS?[\s\S]*?$/i);
  if (frameworks) result.frameworks = extractBulletPoints(frameworks[0]);

  return result;
}
