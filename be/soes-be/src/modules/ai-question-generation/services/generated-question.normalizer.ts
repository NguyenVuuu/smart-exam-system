export function cleanEscapedText(text: string): string {
  if (!text) return text;
  return text
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\\\$/g, "$")
    .replace(/\\(?:le|leq)\b/g, '≤')
    .replace(/\\(?:ge|geq)\b/g, '≥')
    .replace(/\\(?:ne|neq)\b/g, '≠')
    .replace(/\\(?:times)\b/g, '×')
    .replace(/\\(?:cdot)\b/g, '·')
    .replace(/\\(?:pmod|bmod|mod)\b/g, 'mod')
    .replace(/\\(?:log|ln|min|max)\b/g, (cmd) => cmd.slice(1))
    .replace(/\\(?:pm)\b/g, '±')
    .replace(/\\(?:dots|ldots)\b/g, '...')
    .replace(/\\(?:in)\b/g, '∈');
}

export function cleanPlainTextMath(text?: string | null): string {
  if (!text) return "";
  return cleanEscapedText(text)
    .replace(/\$([a-zA-Z0-9_.-]+)\$/g, '$1')
    .replace(/\$([^$]+)\$/g, (_match, inner) => inner)
    .replace(/\$/g, '')
    .trim();
}

export function safeTruncate(text: string, maxLength = 200): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  const targetLen = maxLength - 3;
  const lastSpace = trimmed.lastIndexOf(" ", targetLen);
  const cutPoint = lastSpace >= Math.max(10, targetLen - 30) ? lastSpace : targetLen;
  return `${trimmed.slice(0, cutPoint).trimEnd()}...`;
}

function normalizeTrueFalseLabel(text: string): "Đúng" | "Sai" | null {
  const cleaned = text
    .trim()
    .replace(/^(?:[A-Da-d]|\d+)\s*[.):\-]\s*/, "")
    .replace(/[.:\s]+$/g, "")
    .toLocaleLowerCase("vi");
  if (["true", "đúng", "true (đúng)", "đúng (true)", "true/đúng", "đúng/true"].includes(cleaned)) return "Đúng";
  if (["false", "sai", "false (sai)", "sai (false)", "false/sai", "sai/false"].includes(cleaned)) return "Sai";
  return null;
}

function normalizeTrueFalseOptions(options: Array<{ content?: string; isCorrect?: boolean }>) {
  for (const option of options) {
    if (!option || typeof option.content !== "string") continue;
    const label = normalizeTrueFalseLabel(option.content);
    if (label) option.content = label;
  }

  const correctOptions = options.filter((opt) => opt?.isCorrect === true);
  if (correctOptions.length !== 1) return options;

  const trueOpt = options.find((opt) => opt?.content === "Đúng");
  const falseOpt = options.find((opt) => opt?.content === "Sai");
  const correctLabel = normalizeTrueFalseLabel(String(correctOptions[0]?.content ?? ""));
  if (!correctLabel) return options;

  if ((trueOpt && falseOpt) || options.length === 1) {
    const isTrueCorrect = correctLabel === "Đúng";
    return [
      { content: "Đúng", isCorrect: isTrueCorrect },
      { content: "Sai", isCorrect: !isTrueCorrect },
    ];
  }
  return options;
}

export function normalizeObjectiveFields(payload: unknown) {
  if (!payload || typeof payload !== "object") return payload;
  const questions = (payload as { questions?: unknown }).questions;
  if (!Array.isArray(questions)) return payload;

  for (const question of questions) {
    if (!question || typeof question !== "object") continue;
    const q = question as {
      title?: string;
      content?: string;
      explanation?: string;
      type?: string;
      difficultyReason?: string;
      options?: Array<{ content?: string; isCorrect?: boolean }>;
      testCases?: Array<{ input?: string; expectedOutput?: string; isHidden?: boolean }>;
    };

    if (typeof q.title === "string") q.title = cleanEscapedText(q.title);
    if (typeof q.content === "string") q.content = cleanEscapedText(q.content);
    if (typeof q.explanation === "string") q.explanation = cleanPlainTextMath(q.explanation);

    if (Array.isArray(q.options)) {
      for (const opt of q.options) {
        if (opt && typeof opt.content === "string") opt.content = cleanEscapedText(opt.content);
      }
    }

    if (Array.isArray(q.testCases)) {
      for (const tc of q.testCases) {
        if (tc && typeof tc.input === "string") tc.input = cleanEscapedText(tc.input);
        if (tc && typeof tc.expectedOutput === "string") tc.expectedOutput = cleanEscapedText(tc.expectedOutput);
      }
    }

    if (typeof q.difficultyReason === "string") {
      q.difficultyReason = q.difficultyReason
        .replace(/\u00a0/g, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\*\*|__/g, "")
        .replace(/^\s*[-*#]+\s*/, "")
        .replace(/^\s*(?:lý do xếp độ khó|difficulty reason|lý do)\s*:\s*/i, "")
        .replace(/^\s*(?:mức\s*(?:dễ|trung bình|khó|nhận biết|thông hiểu|vận dụng\s*cao|vận dụng)|easy|medium|hard)\s*:\s*/i, "")
        .replace(/\bHọc sinh\b/g, "Sinh viên")
        .replace(/\bhọc sinh\b/g, "sinh viên")
        .replace(/\bHọc viên\b/g, "Sinh viên")
        .replace(/\bhọc viên\b/g, "sinh viên")
        .replace(/\s+/g, " ")
        .trim();
    }

    if (q.type !== "PROGRAMMING") {
      const primaryText =
        typeof q.content === "string" && q.content.trim()
          ? q.content.trim()
          : typeof q.title === "string" && q.title.trim()
            ? q.title.trim()
            : "";
      if (primaryText) {
        q.content = primaryText;
        const candidateTitle =
          typeof q.title === "string" && q.title.trim() && q.title.trim().length <= 200
            ? q.title.trim()
            : primaryText;
        q.title = safeTruncate(candidateTitle, 200);
      }

      Object.assign(question, {
        language: null,
        timeLimitMs: 2_000,
        memoryLimitMb: 256,
        maxCodeSizeKb: 256,
        testCases: [],
      });

      if (q.type === "TRUE_FALSE") {
        if (typeof q.title === "string" && q.title.trim()) {
          q.title = safeTruncate(toDeclarativeStatement(q.title), 200);
        }
        if (typeof q.content === "string" && q.content.trim()) {
          q.content = toDeclarativeStatement(q.content);
        }
        if (Array.isArray(q.options)) {
          q.options = normalizeTrueFalseOptions(q.options);
        }
      }
    } else {
      delete (q as { sourceLocation?: string | null }).sourceLocation;
      if (typeof q.title === "string" && q.title.trim()) {
        q.title = safeTruncate(q.title.trim(), 200);
      }
    }
  }
  return payload;
}

const WH_WORD_PATTERN = /(?:^|[\s,;:.])(là ai|là gì|cái nào|phần nào|khi nào|tại sao|vì sao|bao nhiêu|như thế nào|what|which|who|when|where|why|how)(?=$|[\s,;:.?!])/i;

function toDeclarativeStatement(text: string): string {
  const trimmed = text.trim();
  if (!trimmed || WH_WORD_PATTERN.test(trimmed)) return trimmed;
  let cleaned = trimmed
    .replace(/^\s*có\s+phải\s+(.+?)\s+(?:hay\s+)?không\s*\??\s*$/i, "$1")
    .replace(/\s+(?:đúng|phải)\s+không\s*\??\s*$/i, "")
    .replace(/\?+\s*$/, "")
    .trim();
  if (cleaned && !/[.!]$/.test(cleaned)) {
    cleaned = `${cleaned}.`;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function normalizeTextForComparison(text?: string): string {
  if (!text) return "";
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(text: string): Set<string> {
  return new Set(text.match(/[a-z0-9àáâãăạảấầẩẫậắằẳẵặèéêẹẻẽếềểễệìíịỉĩòóôõơọỏốồổỗộớờởỡợùúûũưụủứừửữựỳýỵỷỹđ]+|[+\-*/%<>=!]+/gi) ?? []);
}

function isNearDuplicate(candidateWords: Set<string>, existingWords: Set<string>): boolean {
  if (candidateWords.size < 4 || existingWords.size < 4) return false;
  let overlap = 0;
  for (const word of candidateWords) {
    if (existingWords.has(word)) overlap += 1;
  }
  const union = candidateWords.size + existingWords.size - overlap;
  return union > 0 && overlap / union >= 0.78;
}

export function deduplicateQuestions<T extends { title?: string; content?: string }>(questions: T[]): T[] {
  const seenTexts = new Set<string>();
  const seenWordSets: Array<Set<string>> = [];
  const uniqueList: T[] = [];

  for (const q of questions) {
    const key = normalizeTextForComparison(q.title || q.content);
    if (!key || seenTexts.has(key)) {
      continue;
    }
    const words = tokenSet(key);
    if (seenWordSets.some((existing) => isNearDuplicate(words, existing))) {
      continue;
    }
    seenTexts.add(key);
    seenWordSets.push(words);
    uniqueList.push(q);
  }

  return uniqueList;
}
