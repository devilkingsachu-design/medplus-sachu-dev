export type MbbsYearGroup = '1st Year' | '2nd Year' | '3rd Year' | 'Final Year';

export type PyqExamCategory = 'University' | 'NEET PG' | 'INI-CET' | 'USMLE';

export type PyqQuestionFormat = 'mcq' | 'theory';

export interface UnifiedPyqItem {
  id: string;
  subjectId: string;
  topicId: string;
  examCategory: PyqExamCategory;
  sourceBadge: string;
  year?: number;
  format: PyqQuestionFormat;
  question: string;
  options?: [string, string, string, string] | string[];
  correctIndex?: number;
  modelAnswer?: string;
  explanation: string;
  highYieldTag?: string;
  generatedByAi?: boolean;
}

export interface PyqTopicMeta {
  id: string;
  subjectId: string;
  title: string;
  highYieldSummary: string;
}

export interface PyqSubjectMeta {
  id: string;
  name: string;
  shortName: string;
  yearGroup: MbbsYearGroup;
  paperCode: string;
  topics: PyqTopicMeta[];
}
