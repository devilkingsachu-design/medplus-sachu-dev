export interface UniversityPdfPortal {
  id: string;
  title: string;
  subtitle: string;
  tag: 'Official' | '1st Year' | 'Drive PDFs' | 'Free PDFs';
  url: string;
}

export const UNIVERSITY_PDF_PORTALS: UniversityPdfPortal[] = [
  {
    id: 'tnmgrmu-all',
    title: 'TNMGRMU All MBBS Question Papers (1st–Final Year)',
    subtitle: 'University medical e-questions archive across every MBBS phase',
    tag: 'Official',
    url: 'https://www.tnmgrmu.ac.in/examination/question-bank/medical-e-questions/',
  },
  {
    id: 'tnmgrmu-first-year',
    title: 'TNMGRMU First M.B.B.S. Papers (Anatomy, Physio, Biochem)',
    subtitle: 'Direct official question papers for First Year MBBS subjects',
    tag: '1st Year',
    url: 'https://www.tnmgrmu.ac.in/examination/question-bank/medical-e-questions/first-m-b-b-s/',
  },
  {
    id: 'mednotes-drive',
    title: 'MedNotes 1st Prof MBBS Google Drive PDF Folder',
    subtitle: 'Downloadable 1st Prof MBBS question paper PDFs & notes',
    tag: 'Drive PDFs',
    url: 'https://home.mednotes.in/questions/first-year',
  },
  {
    id: 'passmbbs-all',
    title: 'PassMBBS All Subjects Previous Year Papers PDF',
    subtitle: 'Free subject-wise previous year MBBS university PDFs',
    tag: 'Free PDFs',
    url: 'https://passmbbs.in/mbbs/',
  },
];
