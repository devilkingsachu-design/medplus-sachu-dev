import {
  MbbsYearGroup,
  PyqSubjectMeta,
  PyqTopicMeta,
  UnifiedPyqItem,
} from '../types/pyqBank';
import { YEAR1_PYQS, YEAR1_SUBJECTS } from './pyqBank/year1Pyqs';
import { YEAR2_PYQS, YEAR2_SUBJECTS } from './pyqBank/year2Pyqs';
import { YEAR3_PYQS, YEAR3_SUBJECTS } from './pyqBank/year3Pyqs';
import { YEAR4_ALLIED_PYQS, YEAR4_ALLIED_SUBJECTS } from './pyqBank/year4AlliedPyqs';
import { YEAR4_CLINICAL_PYQS, YEAR4_CLINICAL_SUBJECTS } from './pyqBank/year4ClinicalPyqs';

export const MBBS_YEAR_GROUPS: MbbsYearGroup[] = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  'Final Year',
];

export const ALL_19_SUBJECTS: PyqSubjectMeta[] = [
  ...YEAR1_SUBJECTS,
  ...YEAR2_SUBJECTS,
  ...YEAR3_SUBJECTS,
  ...YEAR4_CLINICAL_SUBJECTS,
  ...YEAR4_ALLIED_SUBJECTS,
];

export const ALL_STARTER_PYQS: UnifiedPyqItem[] = [
  ...YEAR1_PYQS,
  ...YEAR2_PYQS,
  ...YEAR3_PYQS,
  ...YEAR4_CLINICAL_PYQS,
  ...YEAR4_ALLIED_PYQS,
];

export const SUBJECT_BY_ID: Record<string, PyqSubjectMeta> = Object.fromEntries(
  ALL_19_SUBJECTS.map((s) => [s.id, s])
);

export const TOPIC_BY_ID: Record<string, PyqTopicMeta> = Object.fromEntries(
  ALL_19_SUBJECTS.flatMap((s) => s.topics.map((t) => [t.id, t]))
);

export function getSubjectsForYear(year: MbbsYearGroup): PyqSubjectMeta[] {
  return ALL_19_SUBJECTS.filter((s) => s.yearGroup === year);
}

export function getStarterPyqsForTopic(topicId: string): UnifiedPyqItem[] {
  return ALL_STARTER_PYQS.filter((q) => q.topicId === topicId);
}

export function getStarterCompetitivePyqs(): UnifiedPyqItem[] {
  return ALL_STARTER_PYQS.filter(
    (q) =>
      q.examCategory === 'NEET PG' ||
      q.examCategory === 'INI-CET' ||
      q.examCategory === 'USMLE'
  );
}
