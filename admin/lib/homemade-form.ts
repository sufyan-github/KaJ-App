export type KindQuestion = {
  id: string;
  labelBn: string;
  labelEn: string;
  type: "TEXT" | "CHOICE";
  options: string[];
  required: boolean;
};

/** "পিস, সেট" as a list: trimmed, no blanks, nothing twice. */
export function splitList(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,،\n]/u)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

/** An id no other question of this kind has; ids stay when words change. */
export function newQuestionId(questions: readonly { id: string }[]): string {
  const taken = new Set(questions.map((question) => question.id));
  let number = questions.length + 1;
  while (taken.has(`q${number}`)) number += 1;
  return `q${number}`;
}
