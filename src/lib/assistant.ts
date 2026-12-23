export const NO_ANSWER =
  "هذه المعلومة غير واردة في دليل نظام TMS2 المرفق، وأقدر أساعدك فقط في الإجراءات والتفاصيل الموجودة داخل الدليل";
export interface Citation {
  id: string;
  source: string;
  page: number;
  section: string;
  book: boolean;
}
export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}
export function validCitations(ids: string[], citations: Citation[]): Citation[] {
  return citations.filter((c) => ids.includes(c.id));
}
export function groundedResult(answer: string, ids: string[], citations: Citation[]) {
  const sources = validCitations(ids, citations);
  return sources.length ? { answer, sources } : { answer: NO_ANSWER, sources: [] };
}
