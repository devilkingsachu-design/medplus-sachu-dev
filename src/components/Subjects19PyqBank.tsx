import { useEffect, useMemo, useState } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { ALL_19_SUBJECTS, ALL_STARTER_PYQS } from '../data/pyqCatalog';

declare const process: { env: { GEMINI_API_KEY?: string } };

type NmcTab = 'notes' | 'pyqs';

interface NotePayload {
  topic: string;
  subject: string;
  concepts: string[];
  clinical: string;
  pyqs: string[];
}

interface PaperQuestionItem {
  q: string;
  years: string;
  key: string;
}

interface PyqPaperBank {
  subject: string;
  paper: string;
  essays: PaperQuestionItem[];
  shortNotes: PaperQuestionItem[];
  shortAnswers: PaperQuestionItem[];
}

interface DetailedAiAnswer {
  question: string;
  subject: string;
  heading: string;
  structuredPoints: string[];
  clinicalNote: string;
  examinerPearl: string;
}

const NMC_CURRICULUM: Record<string, Record<string, string[]>> = {
  'Phase I (1st Year)': {
    Anatomy: [
      'Brachial Plexus',
      'Inguinal Canal',
      'Coronary Circulation',
      'Circle of Willis',
      'Thyroid Gland',
      'Hip Joint',
    ],
    Physiology: [
      'Cardiac Cycle',
      'Action Potential',
      'Nephron & GFR',
      'Hypoxia Types',
      'Synaptic Transmission',
      'Thyroid Hormones',
    ],
    Biochemistry: [
      'Glycolysis & Regulation',
      'TCA Cycle',
      'HMP Shunt',
      'Urea Cycle',
      'DNA Replication',
      'Acid-Base Balance',
    ],
  },
  'Phase II (2nd Year)': {
    Pathology: [
      'Cell Injury & Necrosis',
      'Acute Inflammation',
      'Neoplasia & Metastasis',
      'Myocardial Infarction',
      'Nephrotic Syndrome',
      'Cirrhosis',
    ],
    Microbiology: [
      'Staphylococcus aureus',
      'Mycobacterium tuberculosis',
      'HIV Pathogenesis',
      'Malaria Life Cycle',
      'Dengue Virus',
      'Hospital Acquired Infections',
    ],
    Pharmacology: [
      'Autonomic Nervous System',
      'Antihypertensive Drugs',
      'Beta-Lactam Antibiotics',
      'Antitubercular Drugs (ATT)',
      'NSAIDs',
      'Insulin & Oral Hypoglycemics',
    ],
  },
  'Phase III Part 1 (3rd Year)': {
    'Forensic Medicine': [
      'Thanatology & Postmortem Changes',
      'Mechanical Asphyxia',
      'Firearm Injuries',
      'Organophosphate Poisoning',
      'Medical Negligence',
    ],
    'Community Medicine': [
      'Epidemiological Study Designs',
      'National Immunization Schedule',
      'Tuberculosis (NTEP)',
      'Maternal & Child Health',
      'Biomedical Waste Management',
    ],
  },
  'Phase III Part 2 (Final Year)': {
    'General Medicine': [
      'Heart Failure',
      'Chronic Kidney Disease',
      'Diabetic Ketoacidosis',
      'Stroke Management',
      'COPD & Asthma',
    ],
    'General Surgery': [
      'Shock & Resuscitation',
      'Thyroid Swellings',
      'Acute Appendicitis',
      'Cholelithiasis',
      'Hernias',
    ],
    OBG: [
      'Antenatal Care',
      'Pre-eclampsia & Eclampsia',
      'Postpartum Hemorrhage (PPH)',
      'PCOS',
      'Cervical Cancer Screening',
    ],
    Pediatrics: [
      'Neonatal Resuscitation',
      'Protein Energy Malnutrition (PEM)',
      'Diarrhea & Dehydration',
      'Congenital Heart Diseases',
    ],
    Ophthalmology: [
      'Cataract',
      'Glaucoma',
      'Diabetic Retinopathy',
      'Corneal Ulcer',
    ],
    ENT: ['CSOM', 'Epistaxis', 'Tonsillitis', 'Tracheostomy'],
    Orthopedics: [
      'Fracture Healing',
      'Colles Fracture',
      'Osteomyelitis',
      'Compartment Syndrome',
    ],
    Dermatology: [
      'Psoriasis',
      "Leprosy (Hansen's Disease)",
      'Scabies',
      'Eczema',
    ],
    Psychiatry: [
      'Schizophrenia',
      'Major Depressive Disorder',
      'Bipolar Disorder',
      'Alcohol Withdrawal',
    ],
    Anesthesiology: [
      'General Anesthesia Stages',
      'Spinal Anesthesia',
      'Airway Management',
    ],
    Radiodiagnosis: [
      'Chest X-Ray Interpretation',
      'CT Head in Stroke',
      'Ultrasound in Obstetrics',
    ],
  },
};

const PAPER_OPTIONS = [
  'Paper I (2020-2025 Repeated)',
  'Paper II (2020-2025 Repeated)',
  'Top 25 Most Repeated University PYQs',
  '2024-2025 Model Question Paper',
  'University PYQs (2008-2025)',
] as const;

const PDF_LINKS = [
  {
    title: 'TNMGRMU All MBBS Question Papers (1st–Final Year)',
    tag: 'Official',
    url: 'https://www.tnmgrmu.ac.in/examination/question-bank/medical-e-questions/',
  },
  {
    title: 'TNMGRMU First M.B.B.S. Papers (Anatomy, Physio, Biochem)',
    tag: '1st Year',
    url: 'https://www.tnmgrmu.ac.in/examination/question-bank/medical-e-questions/first-m-b-b-s/',
  },
  {
    title: 'MedNotes 1st Prof MBBS Google Drive PDF Folder',
    tag: 'Drive PDFs',
    url: 'https://home.mednotes.in/questions/first-year',
  },
  {
    title: 'PassMBBS All Subjects Previous Year Papers PDF',
    tag: 'Free PDFs',
    url: 'https://passmbbs.in/mbbs/',
  },
];

const SUBJECT_ALIAS_TO_ID: Record<string, string> = {
  Anatomy: 'anat',
  Physiology: 'physio',
  Biochemistry: 'biochem',
  Pathology: 'patho',
  Microbiology: 'micro',
  Pharmacology: 'pharm',
  'Forensic Medicine': 'fmt',
  'Community Medicine': 'psm',
  'General Medicine': 'med',
  'General Surgery': 'surg',
  OBG: 'obg',
  Pediatrics: 'peds',
  Ophthalmology: 'ophthal',
  ENT: 'ent',
  Orthopedics: 'ortho',
  Dermatology: 'derm',
  Psychiatry: 'psych',
  Anesthesiology: 'anesth',
  Radiodiagnosis: 'radio',
};

const DEFAULT_NOTE: NotePayload = {
  topic: 'Brachial Plexus',
  subject: 'Anatomy',
  concepts: [
    'Formed by ventral rami of C5, C6, C7, C8, and T1 spinal nerves.',
    'Order: Roots -> Trunks -> Divisions -> Cords -> Branches.',
    "Upper trunk (C5, C6) forms Erb's point where 6 nerves meet.",
    'Cords (Lateral, Medial, Posterior) are named by relation to the 2nd part of axillary artery.',
  ],
  clinical:
    "Erb's palsy (upper trunk injury) produces 'Policeman's tip' deformity; Klumpke's palsy (lower trunk) causes claw hand.",
  pyqs: [
    'Describe the formation, relations, branches, and applied anatomy of Brachial Plexus. (15M)',
    "Write a short note on Erb's paralysis. (5M)",
  ],
};

const CACHE_KEY = 'medplus_nmc_qa_cache_v1';

function readNmcCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, T>;
    return parsed[key] ?? null;
  } catch {
    return null;
  }
}

function writeNmcCache<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    parsed[key] = value;
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota issues
  }
}

function getGeminiApiKey(): string {
  const envViteKey = import.meta.env.VITE_GEMINI_API_KEY;
  const envProcessKey = process.env.GEMINI_API_KEY;
  const key = String(envViteKey || envProcessKey || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return '';
  return key;
}

async function generateStructuredJson<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  systemInstruction: string
): Promise<T> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'Gemini API key is missing. Set VITE_GEMINI_API_KEY in your environment variables to use AI Answer generation.'
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const modelCascade = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
  let lastErr: unknown = null;

  for (const model of modelCascade) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
      const text = (response.text ?? '').replace(/```json|```/g, '').trim();
      if (text) {
        return JSON.parse(text) as T;
      }
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Unable to generate AI response right now. Please try again.');
}

export function Subjects19PyqBank() {
  const [activeTab, setActiveTab] = useState<NmcTab>('notes');
  const [selectedPhase, setSelectedPhase] = useState<string>('Phase I (1st Year)');
  const [selectedSubject, setSelectedSubject] = useState<string>('Anatomy');
  const [selectedPaper, setSelectedPaper] = useState<string>(PAPER_OPTIONS[0]);
  const [customTopic, setCustomTopic] = useState('');
  const [customQuestion, setCustomQuestion] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAnswers, setShowAnswers] = useState(false);

  const [activeNote, setActiveNote] = useState<NotePayload | null>(DEFAULT_NOTE);
  const [activePyqBank, setActivePyqBank] = useState<PyqPaperBank | null>(null);

  // Per-question built-in AI Answer state
  const [aiAnswersByKey, setAiAnswersByKey] = useState<Record<string, DetailedAiAnswer>>({});
  const [aiLoadingKey, setAiLoadingKey] = useState<string | null>(null);
  const [customAiAnswer, setCustomAiAnswer] = useState<DetailedAiAnswer | null>(null);
  const [customAiLoading, setCustomAiLoading] = useState(false);

  const phaseList = useMemo(() => Object.keys(NMC_CURRICULUM), []);
  const subjectsInPhase = useMemo(
    () => Object.keys(NMC_CURRICULUM[selectedPhase] ?? {}),
    [selectedPhase]
  );

  // Ensure selectedSubject always belongs to selectedPhase
  useEffect(() => {
    if (!subjectsInPhase.includes(selectedSubject) && subjectsInPhase[0]) {
      setSelectedSubject(subjectsInPhase[0]);
      setActivePyqBank(null);
    }
  }, [subjectsInPhase, selectedSubject]);

  const highYieldTopics = useMemo(
    () => NMC_CURRICULUM[selectedPhase]?.[selectedSubject] ?? [],
    [selectedPhase, selectedSubject]
  );

  // Starter University PYQs from our 19-subject starter bank so All PYQs & Papers is populated right away
  const starterUniversityPyqs = useMemo(() => {
    const mappedId =
      SUBJECT_ALIAS_TO_ID[selectedSubject] ??
      ALL_19_SUBJECTS.find((s) =>
        s.name.toLowerCase().includes(selectedSubject.toLowerCase())
      )?.id;

    if (!mappedId) return [];
    return ALL_STARTER_PYQS.filter(
      (q) => q.subjectId === mappedId && q.examCategory === 'University'
    );
  }, [selectedSubject]);

  // Restore cached PYQ paper if user switches subject/paper
  useEffect(() => {
    const cachedPaper = readNmcCache<PyqPaperBank>(
      `pyq:${selectedSubject}:${selectedPaper}`
    );
    setActivePyqBank(cachedPaper);
    setErrorMsg('');
  }, [selectedSubject, selectedPaper]);

  const handleGenerateNotes = async (subject: string, topic: string) => {
    const cleanTopic = topic.trim();
    if (!cleanTopic) return;
    const cacheKey = `note:${subject}:${cleanTopic.toLowerCase()}`;
    const cached = readNmcCache<NotePayload>(cacheKey);
    if (cached) {
      setActiveNote(cached);
      setErrorMsg('');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          subject: { type: Type.STRING },
          concepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          clinical: { type: Type.STRING },
          pyqs: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['topic', 'subject', 'concepts', 'clinical', 'pyqs'],
      };

      const prompt = `Generate concise, exam-ready NMC CBME MBBS notes for Subject: "${subject}", Topic: "${cleanTopic}".
Include:
- concepts: 4 to 6 high-yield anatomical/physiological/clinical bullet points
- clinical: 1-2 sentence clinical correlation
- pyqs: 2 to 3 Indian MBBS University exam questions with marks like (15M), (10M), or (5M)`;

      const parsed = await generateStructuredJson<NotePayload>(
        prompt,
        schema,
        'You are an Indian MBBS professor following NMC CBME guidelines. Produce accurate, high-yield university exam notes.'
      );
      writeNmcCache(cacheKey, parsed);
      setActiveNote(parsed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not generate notes for this topic.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoadPyqPaper = async (subject: string, paper: string) => {
    const cacheKey = `pyq:${subject}:${paper}`;
    const cached = readNmcCache<PyqPaperBank>(cacheKey);
    if (cached) {
      setActivePyqBank(cached);
      setErrorMsg('');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          paper: { type: Type.STRING },
          essays: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                q: { type: Type.STRING },
                years: { type: Type.STRING },
                key: { type: Type.STRING },
              },
              required: ['q', 'years', 'key'],
            },
          },
          shortNotes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                q: { type: Type.STRING },
                years: { type: Type.STRING },
                key: { type: Type.STRING },
              },
              required: ['q', 'years', 'key'],
            },
          },
          shortAnswers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                q: { type: Type.STRING },
                years: { type: Type.STRING },
                key: { type: Type.STRING },
              },
              required: ['q', 'years', 'key'],
            },
          },
        },
        required: ['subject', 'paper', 'essays', 'shortNotes', 'shortAnswers'],
      };

      const prompt = `Generate a realistic Indian MBBS University Previous Year Question Bank for Subject: "${subject}", Filter: "${paper}".
Include:
- essays: 3 Long Essay questions (10M–15M) with sub-parts, realistic university years asked (between 2008 and 2025), and high-yield answer outline
- shortNotes: 4 Short Note questions (5M) with years asked and 4 key exam points
- shortAnswers: 4 Very Short Answer questions (2M) with years asked and exact 2-line answer`;

      const parsed = await generateStructuredJson<PyqPaperBank>(
        prompt,
        schema,
        'You are an Indian MBBS university exam board setter (TNMGRMU / RGUHS / NMC CBME). Output authentic university theory PYQs and structured answer keys.'
      );
      writeNmcCache(cacheKey, parsed);
      setActivePyqBank(parsed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not fetch University PYQ paper.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateAiAnswer = async (
    questionKey: string,
    questionText: string,
    subjectName: string,
    isCustom = false
  ) => {
    const cleanQ = questionText.trim();
    if (!cleanQ) return;

    // Toggle off if already generated and loaded in state
    if (!isCustom && aiAnswersByKey[questionKey]) {
      setAiAnswersByKey((prev) => {
        const copy = { ...prev };
        delete copy[questionKey];
        return copy;
      });
      return;
    }

    const cacheKey = `ai_ans:${subjectName}:${cleanQ.toLowerCase().slice(0, 120)}`;
    const cached = readNmcCache<DetailedAiAnswer>(cacheKey);
    if (cached) {
      if (isCustom) {
        setCustomAiAnswer(cached);
      } else {
        setAiAnswersByKey((prev) => ({ ...prev, [questionKey]: cached }));
      }
      setErrorMsg('');
      return;
    }

    if (isCustom) {
      setCustomAiLoading(true);
    } else {
      setAiLoadingKey(questionKey);
    }
    setErrorMsg('');

    try {
      const schema = {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          subject: { type: Type.STRING },
          heading: { type: Type.STRING },
          structuredPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          clinicalNote: { type: Type.STRING },
          examinerPearl: { type: Type.STRING },
        },
        required: [
          'question',
          'subject',
          'heading',
          'structuredPoints',
          'clinicalNote',
          'examinerPearl',
        ],
      };

      const prompt = `Write a high-scoring NMC CBME MBBS University Exam Answer for:
Subject: ${subjectName}
Question: ${cleanQ}

Format for full marks in Indian MBBS professional theory exams:
- heading: Clear exam answer title
- structuredPoints: 5 to 7 clearly labeled points covering Definition, Classification/Anatomy/Pathophysiology, Features/Management/Sub-parts asked in the question
- clinicalNote: Applied clinical / surgical / diagnostic correlation (2 sentences)
- examinerPearl: What university examiners look for to award distinction marks (1-2 sentences)`;

      const parsed = await generateStructuredJson<DetailedAiAnswer>(
        prompt,
        schema,
        'You are a senior Indian MBBS university professor and examiner. Write structured, high-scoring university exam answers strictly aligned with NMC CBME textbooks.'
      );
      writeNmcCache(cacheKey, parsed);
      if (isCustom) {
        setCustomAiAnswer(parsed);
      } else {
        setAiAnswersByKey((prev) => ({ ...prev, [questionKey]: parsed }));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate AI Answer right now.'
      );
    } finally {
      if (isCustom) {
        setCustomAiLoading(false);
      } else {
        setAiLoadingKey(null);
      }
    }
  };

  const renderAiAnswerBox = (ans: DetailedAiAnswer) => (
    <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50/70 p-4 space-y-2.5 text-xs sm:text-[13px] leading-relaxed">
      <div className="flex items-center gap-1.5 font-bold text-teal-900">
        <Sparkles className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        <span>AI Answer — {ans.heading}</span>
      </div>
      <ul className="space-y-1.5 list-disc pl-5 text-slate-800">
        {ans.structuredPoints.map((pt, i) => (
          <li key={i}>{pt}</li>
        ))}
      </ul>
      <div className="rounded-md bg-white border border-teal-100 p-2.5 text-slate-800">
        <span className="font-semibold text-teal-900">Clinical Correlation: </span>
        {ans.clinicalNote}
      </div>
      <div className="text-[12px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-2.5">
        <span className="font-semibold">Examiner Distinction Tip: </span>
        {ans.examinerPearl}
      </div>
    </div>
  );

  const renderPaperSection = (
    title: string,
    items: PaperQuestionItem[],
    keyLabel: string,
    prefix: string
  ) => {
    if (!items || items.length === 0) return null;
    return (
      <div className="space-y-2.5 pt-2">
        <h3 className="text-sm font-bold text-amber-900">{title}</h3>
        <div className="space-y-3">
          {items.map((item, idx) => {
            const qKey = `${prefix}:${selectedSubject}:${selectedPaper}:${idx}`;
            const aiAns = aiAnswersByKey[qKey];
            const isLoadingThis = aiLoadingKey === qKey;

            return (
              <div
                key={qKey}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="text-sm font-medium text-slate-900 leading-relaxed">
                    <span className="font-mono font-bold text-slate-500 mr-1.5">
                      {idx + 1}.
                    </span>
                    {item.q}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleGenerateAiAnswer(qKey, item.q, selectedSubject)
                    }
                    disabled={isLoadingThis}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {isLoadingThis ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Generating...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{aiAns ? 'Hide AI Answer' : 'AI Answer'}</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="text-[11px] font-semibold text-teal-800">
                  {item.years}
                </div>

                {showAnswers && (
                  <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs sm:text-[13px] text-slate-800 leading-relaxed">
                    <span className="font-semibold text-slate-900">{keyLabel}: </span>
                    {item.key}
                  </div>
                )}

                {aiAns && renderAiAnswerBox(aiAns)}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="NMC Question Answer"
      className="min-h-[calc(100vh-4rem)] bg-slate-50 text-slate-900"
    >
      {/* Page Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-display tracking-tight">
              NMC Question Answer
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              NMC CBME Concepts, Notes &amp; 19-Subject University PYQ Bank with Built-in AI Answers
            </p>
          </div>

          {/* Two Original Modes */}
          <div
            role="tablist"
            aria-label="NMC Question Answer Mode"
            className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-xl gap-1 self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              onClick={() => setActiveTab('notes')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'notes'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Concepts &amp; Notes</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pyqs'}
              onClick={() => setActiveTab('pyqs')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'pyqs'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>All PYQs &amp; Papers</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Phase & 19-Subject Selector */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
          {/* 4 NMC Phases */}
          <div className="flex flex-wrap items-center gap-2">
            {phaseList.map((phase) => {
              const active = selectedPhase === phase;
              const subjCount = Object.keys(NMC_CURRICULUM[phase]).length;
              return (
                <button
                  key={phase}
                  type="button"
                  onClick={() => {
                    setSelectedPhase(phase);
                    setActivePyqBank(null);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {phase} ({subjCount})
                </button>
              );
            })}
          </div>

          {/* Subjects inside active Phase */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            {subjectsInPhase.map((subj) => {
              const active = selectedSubject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setSelectedSubject(subj);
                    setActivePyqBank(null);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs sm:text-sm">
            {errorMsg}
          </div>
        )}

        {/* Ask Any NMC Question for Instant AI Answer */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Sparkles className="w-4 h-4 text-teal-700" />
            <span>Ask Any {selectedSubject} University Question — Built-in AI Answer</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customQuestion.trim()) {
                  void handleGenerateAiAnswer(
                    'custom',
                    customQuestion,
                    selectedSubject,
                    true
                  );
                }
              }}
              placeholder={`Paste any ${selectedSubject} essay, short note, or viva question for an NMC-structured AI Answer...`}
              aria-label="Enter university question for AI answer"
              className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 focus:bg-white"
            />
            <button
              type="button"
              disabled={customAiLoading || !customQuestion.trim()}
              onClick={() =>
                void handleGenerateAiAnswer(
                  'custom',
                  customQuestion,
                  selectedSubject,
                  true
                )
              }
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {customAiLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Writing AI Answer...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Get AI Answer</span>
                </>
              )}
            </button>
          </div>
          {customAiAnswer && renderAiAnswerBox(customAiAnswer)}
        </div>

        {/* ================= TAB 1: CONCEPTS & NOTES ================= */}
        {activeTab === 'notes' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customTopic.trim()) {
                      void handleGenerateNotes(selectedSubject, customTopic);
                    }
                  }}
                  placeholder={`Type any ${selectedSubject} topic...`}
                  aria-label={`Enter ${selectedSubject} topic`}
                  className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 focus:bg-white"
                />
                <button
                  type="button"
                  disabled={loading || !customTopic.trim()}
                  onClick={() => void handleGenerateNotes(selectedSubject, customTopic)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-3.5 h-3.5" />
                      <span>Generate</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500">
                  High-Yield Topics in {selectedSubject}:
                </div>
                <div className="flex flex-wrap gap-2">
                  {highYieldTopics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => void handleGenerateNotes(selectedSubject, topic)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-teal-800 transition-colors"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loading && (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-teal-800 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating NMC exam notes...</span>
              </div>
            )}

            {activeNote && !loading && (
              <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div>
                  <span className="text-xs font-semibold text-teal-800">
                    {activeNote.subject}
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display mt-0.5">
                    {activeNote.topic}
                  </h2>
                </div>

                <ul className="space-y-2 list-disc pl-5 text-sm leading-relaxed text-slate-800">
                  {activeNote.concepts.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>

                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-950">
                  <span className="font-semibold">Clinical Correlation: </span>
                  {activeNote.clinical}
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Stethoscope className="w-4 h-4 text-teal-700" />
                    <span>Repeated University PYQs (Tap AI Answer for full solution)</span>
                  </div>
                  <div className="space-y-2.5">
                    {activeNote.pyqs.map((pyqText, idx) => {
                      const qKey = `note_pyq:${activeNote.subject}:${activeNote.topic}:${idx}`;
                      const aiAns = aiAnswersByKey[qKey];
                      const isLoadingThis = aiLoadingKey === qKey;

                      return (
                        <div
                          key={qKey}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-medium text-slate-900">
                              {pyqText}
                            </span>
                            <button
                              type="button"
                              disabled={isLoadingThis}
                              onClick={() =>
                                void handleGenerateAiAnswer(
                                  qKey,
                                  pyqText,
                                  activeNote.subject
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 self-start sm:self-auto"
                            >
                              {isLoadingThis ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Generating...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{aiAns ? 'Hide AI Answer' : 'AI Answer'}</span>
                                </>
                              )}
                            </button>
                          </div>
                          {aiAns && renderAiAnswerBox(aiAns)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            )}
          </div>
        )}

        {/* ================= TAB 2: ALL PYQS & PAPERS ================= */}
        {activeTab === 'pyqs' && (
          <div className="space-y-5">
            {/* Paper Select + Load PYQs */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-2.5">
              <select
                value={selectedPaper}
                onChange={(e) => setSelectedPaper(e.target.value)}
                aria-label="Select university question paper filter"
                className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {PAPER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleLoadPyqPaper(selectedSubject, selectedPaper)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Fetching PYQs...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>Load PYQs</span>
                  </>
                )}
              </button>
            </div>

            {loading && (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-teal-800 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Fetching {selectedSubject} University PYQs...</span>
              </div>
            )}

            {/* Loaded Gemini University Paper (Essays / Short Notes / Short Answers) */}
            {activePyqBank && !loading && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-semibold text-teal-800">
                      {activePyqBank.subject}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 font-display">
                      {activePyqBank.paper}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAnswers((s) => !s)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 transition-colors"
                  >
                    {showAnswers ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide Answers</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Answer Key</span>
                      </>
                    )}
                  </button>
                </div>

                {renderPaperSection(
                  'Long Essays (10M – 15M)',
                  activePyqBank.essays,
                  'Answer Outline',
                  'essay'
                )}
                {renderPaperSection(
                  'Short Notes (5M)',
                  activePyqBank.shortNotes,
                  'Key Points',
                  'sn'
                )}
                {renderPaperSection(
                  'Short Answers (2M)',
                  activePyqBank.shortAnswers,
                  'Answer',
                  'sa'
                )}
              </div>
            )}

            {/* Instant Pre-loaded University PYQs for the Selected Subject */}
            {starterUniversityPyqs.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Pre-loaded University Theory PYQs</span>
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                      {selectedSubject} Repeated University Questions (2008–2025)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAnswers((s) => !s)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    {showAnswers ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide Model Keys</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Model Keys</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-3">
                  {starterUniversityPyqs.map((item, idx) => {
                    const qKey = `starter:${item.id}`;
                    const aiAns = aiAnswersByKey[qKey];
                    const isLoadingThis = aiLoadingKey === qKey;

                    return (
                      <div
                        key={item.id}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                              {item.sourceBadge}
                            </span>
                            <p className="text-sm font-medium text-slate-900 leading-relaxed">
                              <span className="font-mono font-bold text-slate-500 mr-1.5">
                                {idx + 1}.
                              </span>
                              {item.question}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isLoadingThis}
                            onClick={() =>
                              void handleGenerateAiAnswer(
                                qKey,
                                item.question,
                                selectedSubject
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 self-start"
                          >
                            {isLoadingThis ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Generating...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{aiAns ? 'Hide AI Answer' : 'AI Answer'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {showAnswers && item.modelAnswer && (
                          <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs sm:text-[13px] text-slate-800 whitespace-pre-line leading-relaxed">
                            <span className="font-semibold text-slate-900 block mb-1">
                              Structured Key Points:
                            </span>
                            {item.modelAnswer}
                          </div>
                        )}

                        {aiAns && renderAiAnswerBox(aiAns)}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Official University Question Paper Portals (PDFs) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-xs font-semibold text-slate-500">
                Official University Question Paper Portals (PDFs):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PDF_LINKS.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs sm:text-[13px] font-medium text-slate-900 transition-colors"
                  >
                    <span className="leading-snug">{link.title}</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold whitespace-nowrap shrink-0">
                      <span>{link.tag}</span>
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
