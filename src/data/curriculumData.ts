import { MBBSYearPhase, OSCEStation } from '../types/medical';

export const MBBS_CURRICULUM: MBBSYearPhase[] = [
  {
    id: 'phase-1',
    yearLabel: 'Phase I · 1st Year MBBS',
    shortLabel: 'Phase I (Preclinical)',
    stageType: 'Preclinical',
    description: 'Foundational normal structure, cellular function, and human metabolism aligned with NMC CBME Phase I competencies (AN, PY, BI).',
    subjects: [
      {
        id: 'subj-anatomy',
        title: 'Human Anatomy',
        nmcCode: 'AN',
        paperFocus: 'Gross, Histology, Embryology & Neuroanatomy',
        systems: [
          {
            id: 'sys-anat-thorax',
            title: 'Thorax & Mediastinum',
            chapters: [
              {
                id: 'chap-heart-pericardium',
                title: 'Pericardium, Heart & Coronary Circulation',
                topics: [
                  {
                    id: 'anat-thorax-heart',
                    title: 'External Features, Chambers & Coronary Blood Supply',
                    estimatedMinutes: 35,
                    learningObjectives: [
                      { code: 'AN22.1', text: 'Describe and demonstrate the subdivisions, sinuses, and blood/nerve supply of the pericardium.', domain: 'Knowledge', core: true },
                      { code: 'AN22.2', text: 'Describe the external and internal features of each chamber of the heart and correlate with valve auscultation.', domain: 'Knowledge', core: true },
                      { code: 'AN22.3', text: 'Describe the origin, course, branches, and territories of right and left coronary arteries and coronary dominance.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Pericardial Sinuses & Borders of the Heart',
                        summary: 'The fibrous pericardium anchors to the central tendon of the diaphragm and blends with the tunica adventitia of great vessels. Inside the serous pericardium lie two surgical sinuses.',
                        keyPoints: [
                          'Transverse pericardial sinus lies posterior to ascending aorta & pulmonary trunk and anterior to SVC/left atrium — used in cardiac surgery to clamp great arteries.',
                          'Oblique pericardial sinus is a cul-de-sac posterior to the left atrium bounded by pulmonary veins and IVC.',
                          'Right border: Right atrium (SVC to IVC); Inferior border: Right ventricle + apical LV; Left border: LV + left auricle.',
                          'Apex beat: Left 5th intercostal space, 9 cm from midsternal line (just medial to midclavicular line).',
                        ],
                        highYieldTable: {
                          headers: ['Valve', 'Anatomical Location (Deep)', 'Auscultatory Area'],
                          rows: [
                            ['Mitral (Bicuspid)', 'Left 4th costal cartilage', 'Apex — Left 5th ICS, MCL'],
                            ['Tricuspid', 'Midline behind 4th ICS', 'Left lower sternal border (5th ICS)'],
                            ['Aortic', 'Left 3rd ICS', 'Right 2nd ICS parasternal'],
                            ['Pulmonary', 'Left 3rd costal cartilage', 'Left 2nd ICS parasternal'],
                          ],
                        },
                      },
                      {
                        heading: 'Coronary Dominance & Venous Drainage',
                        summary: 'Coronary dominance (85% right-dominant) is determined by which artery gives off the Posterior Interventricular (Descending) Artery (PDA).',
                        keyPoints: [
                          'LAD (anterior interventricular branch of LCA) supplies anterior 2/3 of IV septum, apex, and anterolateral LV.',
                          'RCA supplies SA node (60%), AV node (80–90%), RV, and inferior/posterior LV wall in right dominance.',
                          'Coronary sinus lies in the posterior atrioventricular groove and opens into the smooth posterior right atrium guarded by Thebesian valve.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-cadaver-thorax', 'img-heart-gross', 'img-ct-thorax-axial'],
                    atlasTarget: {
                      structureId: 'heart-chambers',
                      layerFocus: ['cardiovascular', 'respiratory', 'skeletal'],
                      recommendedPlane: 'coronal',
                      caption: 'Inspect 4-chamber heart orientation, sternal angle great vessel relations, and coronary vessels.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Beck Triad in Cardiac Tamponade',
                        presentation: 'Hypotension, muffled heart sounds, and elevated JVP (neck vein distension) following penetrating chest trauma or pericardial effusion.',
                        anatomicalOrPhysiologicalBasis: 'Inelastic fibrous pericardium prevents acute expansion; rising intrapericardial pressure compresses thin-walled right atrium/ventricle, reducing preload.',
                        managementFocus: 'Emergent pericardiocentesis via left xiphocostal angle (Marfan approach) directed toward left shoulder.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-an22-1',
                        exam: 'NEET PG 2024',
                        question: 'A cardiac surgeon passes a finger posterior to the ascending aorta and pulmonary trunk and anterior to the SVC to apply a cross-clamp during bypass. Which anatomical space is utilized?',
                        answer: 'Transverse pericardial sinus',
                        highYieldNote: 'Develops from degeneration of the dorsal mesocardium separating arterial (outflow) and venous (inflow) ends of the primitive heart tube.',
                      },
                      {
                        id: 'pyq-an22-2',
                        exam: 'MBBS Prof Paper I',
                        question: 'Enumerate the structures forming the borders and surfaces of the heart and state the nerve supply of the fibrous vs visceral pericardium.',
                        answer: 'Fibrous & parietal serous pericardium: Phrenic nerve (C3–C5, pain-sensitive, referred to C4 shoulder). Visceral pericardium (epicardium): Autonomic cardiac plexus (insensitive to sharp somatic pain).',
                        highYieldNote: 'Classic anatomy viva favorite distinguishing somatic phrenic pain from ischemic visceral pain.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-an22-1',
                        stem: 'A 58-year-old man presents with acute inferior wall myocardial infarction and complete heart block (3rd-degree AV block). Occlusion of which vessel is most likely responsible in a right-dominant circulation?',
                        options: ['Left anterior descending artery', 'Right coronary artery', 'Left circumflex artery', 'Diagonal branch of LAD'],
                        correctIndex: 1,
                        explanation: 'In ~85–90% of individuals, the AV nodal artery arises from the RCA near the crux of the heart; RCA occlusion causes inferior MI and AV conduction block.',
                        difficulty: 'NEET PG',
                      },
                      {
                        id: 'mcq-an22-2',
                        stem: 'Which internal landmark in the right atrium separates the smooth posterior sinus venarum from the rough pectinate anterior wall?',
                        options: ['Moderator band', 'Crista terminalis', 'Limbus fossa ovalis', 'Torus aorticus'],
                        correctIndex: 1,
                        explanation: 'Internally, the crista terminalis (corresponding externally to the sulcus terminalis) demarcates the smooth sinus venarum from trabeculated pectinate muscles.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What is the moderator band (septomarginal trabecula) and what does it carry?',
                        expectedAnswer: 'A muscular bridge in the right ventricle extending from the interventricular septum to the base of the anterior papillary muscle; it transmits the right bundle branch of the conducting system.',
                        examinerTip: 'Point directly to the lower right ventricular cavity on the wet heart specimen.',
                      },
                      {
                        question: 'How do you anatomically orient a dissected heart specimen in the anatomical position?',
                        expectedAnswer: 'Hold apex directed downwards, forwards, and to the left; pulmonary trunk anterior and leftward to ascending aorta; IVC opening posteriorly.',
                        examinerTip: 'Always check the thick circular LV wall by gentle palpation before answering.',
                      },
                    ],
                    revisionPearls: [
                      'Transverse sinus = Anterior to SVC/LA, Posterior to Aorta/Pulmonary trunk.',
                      'Coronary blood flow peaks during ventricular DIASTOLE (especially in the LV).',
                      'Smallest cardiac veins (venae cordis minimae / Thebesian veins) open directly into all 4 chambers.',
                    ],
                    mnemonic: 'Aorta & Pulmonary trunk are in Front of Transverse sinus ("A-P in Front of T").',
                  },
                ],
              },
            ],
          },
          {
            id: 'sys-anat-neuro',
            title: 'Neuroanatomy & Head-Neck',
            chapters: [
              {
                id: 'chap-circle-willis',
                title: 'Cerebral Vasculature, Meninges & Dural Sinuses',
                topics: [
                  {
                    id: 'anat-neuro-circle-willis',
                    title: 'Circle of Willis, Cortical Territories & Herniation Syndromes',
                    estimatedMinutes: 30,
                    learningObjectives: [
                      { code: 'AN62.6', text: 'Describe the formation, branches, and functional significance of the Circle of Willis and cerebral arterial territories.', domain: 'Knowledge', core: true },
                      { code: 'AN30.1', text: 'Explain the dural folds, dural venous sinuses, and cavernous sinus relations.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Circle of Willis & Lenticulostriate Branches',
                        summary: 'Anastomotic arterial polygon in the interpeduncular cistern linking the internal carotid and vertebrobasilar systems.',
                        keyPoints: [
                          'Formed by ACA, AComA, ICA terminal segment, PComA, and PCA (not MCA directly, though MCA continues from ICA).',
                          'Commonest site of Berry (saccular) aneurysm: Anterior Communicating Artery (AComA) junction (~35%) -> subarachnoid hemorrhage.',
                          'PComA aneurysm classically compresses CN III (oculomotor nerve) -> "down and out" eye + blown pupil.',
                          'Charcot-Bouchard microaneurysms of lateral lenticulostriate arteries (from MCA) cause hypertensive basal ganglia hemorrhage.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-brain-mri-sagittal'],
                    atlasTarget: {
                      structureId: 'brain-cerebrum',
                      layerFocus: ['nervous', 'skeletal'],
                      recommendedPlane: 'sagittal',
                      caption: 'Explore cerebral hemispheres, brainstem, and cranium in midline sagittal cross-section.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Pterion Trauma & Epidural Hematoma',
                        presentation: 'Brief loss of consciousness after temporal blow, followed by a lucid interval, then rapid deterioration with ipsilateral fixed dilated pupil.',
                        anatomicalOrPhysiologicalBasis: 'Thin H-shaped pterion overlies anterior division of middle meningeal artery; blood strips periosteal dura forming a biconvex lens that cannot cross suture lines.',
                        managementFocus: 'Urgent CT head and neurosurgical burr hole / craniotomy evacuation.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-an62-1',
                        exam: 'INI-CET May 2024',
                        question: 'A patient presents with sudden diplopia and ptosis with a dilated pupil that fails to react to light. MRI angiography shows a saccular aneurysm. Which vessel is most likely involved?',
                        answer: 'Posterior Communicating Artery (PComA)',
                        highYieldNote: 'CN III runs directly adjacent to the PComA between PCA and SCA; pupillary fibers lie superficially.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-an62-1',
                        stem: 'Which cranial nerve lies on the lateral aspect of the internal carotid artery inside the cavernous sinus rather than within its lateral dural wall?',
                        options: ['CN III (Oculomotor)', 'CN IV (Trochlear)', 'CN VI (Abducent)', 'CN V1 (Ophthalmic)'],
                        correctIndex: 2,
                        explanation: 'CN VI runs freely through the cavernous sinus inferolateral to the ICA, making it the first nerve affected in cavernous sinus thrombosis or ICA aneurysm.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'List the structures passing through the lateral wall of the cavernous sinus from superior to inferior.',
                        expectedAnswer: 'Oculomotor (CN III), Trochlear (CN IV), Ophthalmic (V1), and Maxillary (V2) nerves.',
                        examinerTip: 'Remember "O TOM CAT": OTOM in lateral wall, CA (Carotid + Abducent) inside.',
                      },
                    ],
                    revisionPearls: [
                      'ACA infarct: Contralateral lower limb weakness & sensory loss.',
                      'MCA infarct: Contralateral face & upper limb weakness + aphasia (dominant) or hemineglect.',
                      'PCA infarct: Contralateral homonymous hemianopia with macular sparing.',
                    ],
                    mnemonic: 'O-TOM-CA(T) for Cavernous Sinus: Oculomotor, Trochlear, Ophthalmic, Maxillary in lateral wall; Carotid & Abducent inside.',
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-physiology',
        title: 'Human Physiology',
        nmcCode: 'PY',
        paperFocus: 'Systemic Physiology, Electrophysiology & Homeostasis',
        systems: [
          {
            id: 'sys-phys-cvs',
            title: 'Cardiovascular Physiology',
            chapters: [
              {
                id: 'chap-cardiac-cycle',
                title: 'Cardiac Cycle & Pressure-Volume Mechanics',
                topics: [
                  {
                    id: 'phys-cvs-cycle',
                    title: 'Wiggers Diagram, PV Loop & Heart Sounds',
                    estimatedMinutes: 30,
                    learningObjectives: [
                      { code: 'PY5.3', text: 'Discuss the events occurring during the cardiac cycle, correlating pressure, volume, ECG, and phonocardiogram.', domain: 'Knowledge', core: true },
                      { code: 'PY5.4', text: 'Describe cardiac output regulation, preload, afterload, and Frank-Starling mechanism.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Phases of the Cardiac Cycle (0.8 sec at 75 bpm)',
                        summary: 'Ventricular systole (0.3 s) and diastole (0.5 s) orchestrate unidirectional blood flow across pressure gradients.',
                        keyPoints: [
                          'Isovolumetric contraction: Between mitral closure (S1) and aortic valve opening; highest myocardial O2 consumption.',
                          'Rapid & slow ejection: LV pressure peaks at ~120 mmHg; stroke volume ~70 mL; ejection fraction = SV/EDV (~58–65%).',
                          'Isovolumetric relaxation: Between aortic closure (S2, dicrotic notch) and mitral opening.',
                          'JVP waves: "a" (atrial contraction — absent in AF), "c" (tricuspid bulging), "x" descent, "v" (passive atrial filling), "y" descent (rapid RV filling).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-physio-wiggers', 'img-ecg-stemi'],
                    atlasTarget: {
                      structureId: 'heart-chambers',
                      layerFocus: ['cardiovascular'],
                      caption: 'Correlate ventricular chambers and valve mechanics with the Pressure-Volume Loop.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Cannon "a" Waves in Complete Heart Block',
                        presentation: 'Intermittent giant neck vein pulsations seen on JVP inspection.',
                        anatomicalOrPhysiologicalBasis: 'Right atrium contracts against a closed tricuspid valve when P waves dissociate from QRS complexes.',
                        managementFocus: 'Atropine / temporary pacing and permanent pacemaker evaluation.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-py53-1',
                        exam: 'NEET PG 2023',
                        question: 'Which JVP waveform abnormality is pathognomonic of constrictive pericarditis ("square root" dip-and-plateau ventricular filling)?',
                        answer: 'Prominent, rapid "y" descent (Friedreich sign)',
                        highYieldNote: 'In contrast, cardiac tamponade displays an absent "y" descent and prominent "x" descent.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-py53-1',
                        stem: 'An increase in systemic arterial afterload primarily shifts which boundary of the left ventricular Pressure-Volume loop?',
                        options: ['Increases end-diastolic volume only', 'Raises isovolumetric contraction height and increases end-systolic volume (reduces SV)', 'Decreases end-systolic pressure-volume relation slope', 'Eliminates isovolumetric relaxation'],
                        correctIndex: 1,
                        explanation: 'Higher afterload requires greater LV pressure to open the aortic valve, increasing ESV and transiently decreasing stroke volume.',
                        difficulty: 'INI-CET',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What causes physiological splitting of the second heart sound (S2) during inspiration?',
                        expectedAnswer: 'Inspiration lowers intrathoracic pressure, increasing venous return to the right heart -> prolongs RV ejection -> delays P2, while reduced pulmonary venous return causes earlier A2.',
                        examinerTip: 'Distinguish wide fixed splitting (ASD) from paradoxical splitting (LBBB, severe AS).',
                      },
                    ],
                    revisionPearls: [
                      'S3 = rapid passive ventricular filling (volume overload / young athletes); S4 = atrial kick into stiff non-compliant ventricle (LVH, AS).',
                      'Coronary sinus O2 extraction is ~75% at rest; increased myocardial demand requires increased coronary blood flow.',
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'sys-phys-resp',
            title: 'Respiratory Physiology',
            chapters: [
              {
                id: 'chap-gas-transport',
                title: 'Oxygen Transport & Bohr-Haldane Effects',
                topics: [
                  {
                    id: 'phys-resp-oxyhb',
                    title: 'Oxyhemoglobin Dissociation Curve & Hypoxia',
                    estimatedMinutes: 25,
                    learningObjectives: [
                      { code: 'PY6.3', text: 'Describe transport of oxygen and carbon dioxide, sigmoidal Hb-O2 curve, P50, and Bohr/Haldane effects.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Positive Cooperativity & P50 Shifts',
                        summary: 'Binding of each O2 molecule to heme iron triggers T-to-R conformational shift, creating the sigmoidal curve.',
                        keyPoints: [
                          'Right shift (↑P50, ↓affinity, ↑O2 delivery): ↑CO2, ↑H+ (low pH), ↑2,3-BPG, Exercise, ↑Temperature.',
                          'Left shift (↓P50, ↑affinity): Alkalosis, hypothermia, ↓2,3-BPG (stored bank blood), HbF, methemoglobin, CO.',
                          'Dissolved O2 = 0.003 × PaO2 (only 0.3 mL/dL at PaO2 100 mmHg); Hb-bound = 1.34 × Hb × SaO2 (~19.8 mL/dL).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-physio-oxyhb', 'img-chest-xray-pa'],
                    atlasTarget: {
                      structureId: 'lungs-tracheobronchial',
                      layerFocus: ['respiratory', 'cardiovascular'],
                      caption: 'Inspect alveolar-pulmonary capillary interface in the 3D thorax.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Carbon Monoxide Poisoning',
                        presentation: 'Headache, cherry-red mucosae (late), normal PaO2 on ABG, falsely normal SpO2 on standard pulse oximetry.',
                        anatomicalOrPhysiologicalBasis: 'CO has ~240x affinity for Hb, forms carboxyhemoglobin, shifts remaining sites LEFT, and inhibits cytochrome c oxidase.',
                        managementFocus: '100% normobaric or hyperbaric O2 immediately (reduces CO half-life from 320 min to ~23 min).',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-py63-1',
                        exam: 'NEET PG 2024',
                        question: 'A patient receives massive transfusion of 14-day-old banked packed RBCs. Why is tissue oxygen unloading impaired initially?',
                        answer: 'Depletion of 2,3-BPG shifts the oxyhemoglobin dissociation curve to the left',
                        highYieldNote: 'Use CPDA-1 or SAGM preservatives to slow 2,3-BPG decline.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-py63-1',
                        stem: 'Which physiological phenomenon explains why oxygenation of hemoglobin in pulmonary capillaries promotes unloading of CO2 into the alveoli?',
                        options: ['Bohr effect', 'Haldane effect', 'Hamburger phenomenon', 'Ventilation-perfusion matching'],
                        correctIndex: 1,
                        explanation: 'The Haldane effect states that binding of O2 to hemoglobin decreases its affinity for H+ and carbamino-CO2, facilitating CO2 exhalation.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Why does fetal hemoglobin (HbF) have a left-shifted dissociation curve compared to maternal HbA?',
                        expectedAnswer: 'HbF (alpha2-gamma2) lacks histidine residues on gamma chains, so it binds 2,3-BPG poorly, yielding higher O2 affinity for placental O2 transfer.',
                        examinerTip: 'State the subunit change (beta -> gamma) and poor 2,3-BPG interaction clearly.',
                      },
                    ],
                    revisionPearls: [
                      'CADET face Right: CO2, Acid, 2,3-DPG, Exercise, Temperature.',
                      'Bohr = Tissue O2 unloading (driven by CO2/H+); Haldane = Lung CO2 unloading (driven by O2).',
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'sys-phys-renal',
            title: 'Renal Physiology',
            chapters: [
              {
                id: 'chap-gfr-tubular',
                title: 'Glomerular Filtration Rate & Autoregulation',
                topics: [
                  {
                    id: 'phys-renal-gfr',
                    title: 'GFR Determinants, Clearance & RAAS',
                    estimatedMinutes: 28,
                    learningObjectives: [
                      { code: 'PY7.3', text: 'Describe mechanisms of urine formation, GFR regulation, tubuloglomerular feedback, and renal clearance.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Starling Forces & Autoregulation (MAP 80–180 mmHg)',
                        summary: 'GFR (~125 mL/min or 180 L/day) is maintained constant across wide arterial pressures via myogenic response and macula densa tubuloglomerular feedback.',
                        keyPoints: [
                          'Inulin clearance measures true GFR; PAH clearance measures Effective Renal Plasma Flow (ERPF).',
                          'Filtration Fraction (FF) = GFR / RPF ≈ 20%.',
                          'Angiotensin II preferentially constricts efferent arteriole -> preserves GFR during hypovolemia (raises FF).',
                          'Prostaglandins dilate afferent arteriole -> NSAIDs precipitate AKI in dehydrated patients.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-histo-glomerulus'],
                    atlasTarget: {
                      structureId: 'kidneys-ureters',
                      layerFocus: ['urogenital', 'cardiovascular'],
                      caption: 'Inspect bilateral kidneys, renal hilar VAP relationship, and ureters.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'ACE Inhibitor-Induced AKI in Bilateral Renal Artery Stenosis',
                        presentation: 'Acute rise in serum creatinine >30% shortly after starting enalapril in a hypertensive arteriopath.',
                        anatomicalOrPhysiologicalBasis: 'GFR depends on Angiotensin II-mediated efferent arteriolar constriction; blocking Ang II collapses glomerular capillary hydrostatic pressure.',
                        managementFocus: 'Discontinue ACEi/ARB immediately and perform renal Doppler / MRA.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-py73-1',
                        exam: 'INI-CET Nov 2023',
                        question: 'A substance is freely filtered at the glomerulus, neither reabsorbed nor secreted, and its renal clearance equals 125 mL/min. Which substance is this?',
                        answer: 'Inulin (exogenous gold standard for GFR)',
                        highYieldNote: 'Creatinine slightly overestimates GFR by ~10% due to minor proximal tubular secretion.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-py73-1',
                        stem: 'Which arteriolar effect is caused by low-dose dopamine or prostaglandins (PGE2/PGI2) on renal hemodynamics?',
                        options: ['Efferent vasoconstriction', 'Afferent vasodilation increasing RPF and GFR', 'Mesangial contraction reducing Kf', 'Ureteric spasm'],
                        correctIndex: 1,
                        explanation: 'Renal prostaglandins dilate the afferent arteriole to preserve RBF and GFR during volume depletion.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What is the Triple Whammy nephrotoxic drug combination?',
                        expectedAnswer: 'ACEi/ARB (dilates efferent) + NSAID (constricts afferent) + Diuretic (volume depletion) — collapses glomerular filtration pressure.',
                        examinerTip: 'Mention this during both Physiology and Phase II Pharmacology vivas.',
                      },
                    ],
                    revisionPearls: [
                      'Clearance = (U × V) / P. If Clearance < GFR -> net reabsorption; if Clearance > GFR -> net secretion.',
                      'Right kidney is 1–2 cm lower than left due to the liver.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-biochem',
        title: 'Biochemistry',
        nmcCode: 'BI',
        paperFocus: 'Clinical Enzymology, Bioenergetics & Organ Function Tests',
        systems: [
          {
            id: 'sys-biochem-lfts',
            title: 'Clinical Enzymology & Hepatic Biochemistry',
            chapters: [
              {
                id: 'chap-lfts-heme',
                title: 'Bilirubin Metabolism, Jaundice & Liver Function Tests',
                topics: [
                  {
                    id: 'biochem-lft-bilirubin',
                    title: 'Unconjugated vs Conjugated Hyperbilirubinemia & Enzymology',
                    estimatedMinutes: 22,
                    learningObjectives: [
                      { code: 'BI6.13', text: 'Describe functions of liver and interpret liver function tests including Van den Bergh reaction.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Bilirubin Pathway & Diagnostic Differentiation',
                        summary: 'Heme oxygenase converts heme to biliverdin -> unconjugated bilirubin (albumin-bound) -> UDP-glucuronosyltransferase (UGT1A1) conjugates with glucuronic acid in hepatocyte smooth ER.',
                        keyPoints: [
                          'Pre-hepatic (hemolytic): Indirect bilirubin ↑, urine bilirubin ABSENT (water-insoluble), urine urobilinogen ↑↑.',
                          'Obstructive (cholestatic): Direct bilirubin ↑, ALP & GGT markedly ↑, pale clay-colored stools, dark urine (positive Fouchet test).',
                          'Hepatocellular: AST/ALT markedly ↑ (AST:ALT > 2:1 in alcoholic hepatitis due to B6 deficiency & mitochondrial AST).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-liver-histology'],
                    atlasTarget: {
                      structureId: 'liver-gallbladder',
                      layerFocus: ['digestive'],
                      caption: 'Locate biliary drainage from liver lobes through gallbladder & common bile duct.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Gilbert Syndrome vs Crigler-Najjar Type I',
                        presentation: 'Mild fluctuating unconjugated jaundice precipitated by fasting/stress vs severe neonatal kernicterus.',
                        anatomicalOrPhysiologicalBasis: 'Partial UGT1A1 promoter mutation (~30% activity) in Gilbert vs complete absence in Crigler-Najjar Type I.',
                        managementFocus: 'Reassurance in Gilbert; phototherapy/liver transplant in Crigler-Najjar Type I.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-bi613-1',
                        exam: 'NEET PG 2022',
                        question: 'A chronic alcoholic presents with jaundice and tender hepatomegaly. AST is 210 U/L and ALT is 82 U/L. What explains AST > ALT in alcoholic liver disease?',
                        answer: 'Pyridoxal-5-phosphate (Vitamin B6) deficiency impairs ALT synthesis more severely than AST',
                        highYieldNote: 'AST:ALT > 2:1 with total transaminases usually < 300 U/L is classic for alcoholic hepatitis.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-bi613-1',
                        stem: 'Which enzyme is most specific to confirm that an elevated alkaline phosphatase (ALP) originates from the hepatobiliary tract rather than bone?',
                        options: ['Lactate dehydrogenase (LDH)', 'Gamma-glutamyl transferase (GGT)', 'Aldolase', 'Acid phosphatase'],
                        correctIndex: 1,
                        explanation: 'GGT rises concurrently with ALP in cholestasis, whereas isolated ALP elevation with normal GGT points to bone pathology (Paget disease, osteomalacia, growth).',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Why does Dubin-Johnson syndrome produce a black liver on gross appearance?',
                        expectedAnswer: 'Defect in MRP2 canalicular bilirubin transporter causes accumulation of polymerized epinephrine metabolites (melanin-like pigment) in centrilobular hepatocytes.',
                        examinerTip: 'Contrast with Rotor syndrome (normal liver color, defect in OATP1B1/1B3 uptake).',
                      },
                    ],
                    revisionPearls: [
                      'Biphasic Van den Bergh reaction = Hepatocellular jaundice.',
                      '5-nucleotidase and GGT confirm biliary origin of high ALP.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'phase-2',
    yearLabel: 'Phase II · 2nd Year MBBS',
    shortLabel: 'Phase II (Paraclinical)',
    stageType: 'Paraclinical',
    description: 'Mechanisms of disease, histopathology, rational therapeutics, antimicrobials, and forensic medicine (PA, PH, MI, FM).',
    subjects: [
      {
        id: 'subj-pathology',
        title: 'Pathology',
        nmcCode: 'PA',
        paperFocus: 'General & Systemic Histopathology',
        systems: [
          {
            id: 'sys-path-git',
            title: 'Hepatobiliary Pathology',
            chapters: [
              {
                id: 'chap-cirrhosis',
                title: 'Chronic Liver Disease, Cirrhosis & Portal Hypertension',
                topics: [
                  {
                    id: 'path-git-cirrhosis',
                    title: 'Pathogenesis of Cirrhosis & Porto-Systemic Shunts',
                    estimatedMinutes: 30,
                    learningObjectives: [
                      { code: 'PA25.4', text: 'Describe the pathophysiology, morphology, and complications of hepatic cirrhosis and portal hypertension.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Stellate Cell Activation & Nodular Fibrosis',
                        summary: 'Diffuse bridging fibrosis + parenchymal regenerative nodules replacing normal lobular architecture.',
                        keyPoints: [
                          'Ito (hepatic stellate) cells in Space of Disse transdifferentiate into contractile myofibroblasts secreting Type I & III collagen.',
                          'Capillarization of sinusoids (loss of endothelial fenestrations) impairs hepatocyte-blood exchange and raises intrahepatic vascular resistance.',
                          'Portal hypertension (>10–12 mmHg) opens 4 porto-systemic anastomoses: esophageal varices, caput medusae, hemorrhoids, retroperitoneal veins of Retzius.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-liver-histology'],
                    atlasTarget: {
                      structureId: 'liver-gallbladder',
                      layerFocus: ['digestive', 'cardiovascular'],
                      caption: 'Inspect hepatic parenchyma, portal inflow, and systemic IVC drainage.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Esophageal Variceal Hemorrhage',
                        presentation: 'Massive painless hematemesis in a patient with ascites, spider nevi, and splenomegaly.',
                        anatomicalOrPhysiologicalBasis: 'Left gastric vein (portal) anastomoses with esophageal veins draining into azygos vein (systemic) at lower esophagus.',
                        managementFocus: 'Resuscitation, IV terlipressin/octreotide, ceftriaxone prophylaxis, and urgent endoscopic variceal band ligation (EVL).',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-pa25-1',
                        exam: 'NEET PG 2023',
                        question: 'Which extracellular matrix collagen type increases most markedly in the Space of Disse during hepatic cirrhosis?',
                        answer: 'Type I and Type III fibrillar collagen',
                        highYieldNote: 'Normal Space of Disse contains non-fibrillar Type IV collagen; replacement by Type I/III causes sinusoidal capillarization.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-pa25-1',
                        stem: 'On liver biopsy of an alcoholic patient, eosinophilic rope-like intracytoplasmic inclusions composed of ubiquitinated intermediate filaments (cytokeratin 8/18) are seen. What are these?',
                        options: ['Councilman bodies', 'Mallory-Denk bodies', 'Russell bodies', 'Psammoma bodies'],
                        correctIndex: 1,
                        explanation: 'Mallory-Denk bodies are tangled cytokeratin 8/18 filaments characteristic of alcoholic hepatitis, NASH, and Wilson disease.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Differentiate micronodular from macronodular cirrhosis with examples.',
                        expectedAnswer: 'Micronodular (<3 mm uniform nodules): Alcoholic cirrhosis, hemochromatosis. Macronodular (>3 mm irregular nodules): Chronic Hepatitis B/C, Wilson disease.',
                        examinerTip: 'State the exact 3 mm cutoff cleanly.',
                      },
                    ],
                    revisionPearls: [
                      'SAAG ≥ 1.1 g/dL indicates portal hypertension (cirrhosis, heart failure, Budd-Chiari).',
                      'Zone 3 (centrilobular) is most sensitive to hypoxia and acetaminophen toxicity.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-pharmacology',
        title: 'Pharmacology',
        nmcCode: 'PH',
        paperFocus: 'Autonomic, Cardiovascular & Antimicrobial Pharmacology',
        systems: [
          {
            id: 'sys-pharm-cvs',
            title: 'Cardiovascular & Autonomic Pharmacology',
            chapters: [
              {
                id: 'chap-antiischemic',
                title: 'Anti-Anginals, Antiplatelets & Heart Failure Drugs',
                topics: [
                  {
                    id: 'pharm-cvs-acs-drugs',
                    title: 'Antiplatelets, Beta-Blockers, Nitrates & Statins',
                    estimatedMinutes: 25,
                    learningObjectives: [
                      { code: 'PH1.27', text: 'Describe mechanisms, adverse effects, and rational prescribing in ischemic heart disease and ACS.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Dual Antiplatelet Therapy & Hemodynamic Unloading',
                        summary: 'Acute coronary management combines immediate antithrombotic therapy with myocardial O2 demand reduction.',
                        keyPoints: [
                          'Aspirin irreversibly acetylates COX-1 -> blocks TXA2 for platelet lifespan (7–10 days).',
                          'P2Y12 inhibitors: Clopidogrel/Prasugrel (irreversible prodrugs) vs Ticagrelor (reversible direct-acting; causes dyspnea & ventricular pauses).',
                          'Nitrates donate NO -> ↑cGMP -> venous > arterial dilation -> ↓preload and LV wall tension (contraindicated with PDE-5 inhibitors & RV MI).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-ecg-stemi', 'img-heart-gross'],
                    atlasTarget: {
                      structureId: 'heart-chambers',
                      layerFocus: ['cardiovascular'],
                      caption: 'Visualize coronary perfusion territories targeted by anti-ischemic therapy.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Nitrates Contraindicated in Inferior + RV Infarction',
                        presentation: 'Severe refractory hypotension after sublingual nitroglycerin in a patient with JVP elevation, clear lungs, and ST elevation in V4R.',
                        anatomicalOrPhysiologicalBasis: 'RV infarction depends critically on high venous preload to drive passive flow into pulmonary arteries; venodilation collapses cardiac output.',
                        managementFocus: 'Stop nitrates immediately and administer IV crystalloid fluid boluses.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-ph127-1',
                        exam: 'INI-CET May 2023',
                        question: 'Which P2Y12 receptor antagonist is contraindicated in patients with a prior history of TIA or ischemic stroke due to increased intracranial bleeding risk?',
                        answer: 'Prasugrel',
                        highYieldNote: 'TRITON-TIMI 38 trial also advises caution in age ≥ 75 years and body weight < 60 kg.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-ph127-1',
                        stem: 'Which mortality-reducing drug class in HFrEF directly inhibits neprilysin while blocking AT1 receptors (ARNI) and requires a 36-hour washout after ACE inhibitors to prevent angioedema?',
                        options: ['Ivabradine', 'Sacubitril-Valsartan', 'Spironolactone', 'Empagliflozin'],
                        correctIndex: 1,
                        explanation: 'Sacubitril inhibits neprilysin (increasing natriuretic peptides & bradykinin). Overlapping with an ACE inhibitor risks severe bradykinin-mediated angioedema.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Why must a 10–12 hour nitrate-free interval be maintained daily during chronic transdermal nitrate therapy?',
                        expectedAnswer: 'To prevent nitrate tolerance caused by depletion of vascular sulfhydryl groups and neurohormonal counter-regulation.',
                        examinerTip: 'Note that N-acetylcysteine replenishes sulfhydryl groups.',
                      },
                    ],
                    revisionPearls: [
                      '4 Pillars of HFrEF: ARNI/ACEi + Beta-blocker (Carvedilol/Metoprolol succinate/Bisoprolol) + MRA + SGLT2 inhibitor.',
                      'High-intensity statins (Atorvastatin 40–80 mg, Rosuvastatin 20–40 mg) stabilize atherosclerotic plaque fibrous caps.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-microbiology',
        title: 'Microbiology',
        nmcCode: 'MI',
        paperFocus: 'Clinical Bacteriology, Virology & Hospital Infection Control',
        systems: [
          {
            id: 'sys-micro-resp',
            title: 'Respiratory & Systemic Infections',
            chapters: [
              {
                id: 'chap-tb-pneumonia',
                title: 'Mycobacterium tuberculosis & Community-Acquired Pneumonia',
                topics: [
                  {
                    id: 'micro-resp-tb',
                    title: 'Pulmonary TB Diagnostics, CBNAAT & NTEP Regimen',
                    estimatedMinutes: 25,
                    learningObjectives: [
                      { code: 'MI6.3', text: 'Describe laboratory diagnosis (ZN stain, CBNAAT/GeneXpert, LJ/MGIT culture) and drug resistance mechanisms of M. tuberculosis.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Acid-Fast Bacilli & Rapid Molecular Diagnostics',
                        summary: 'Mycolic acid-rich cell wall resists decolorization by 20–25% H2SO4 on Ziehl-Neelsen staining.',
                        keyPoints: [
                          'CBNAAT (Cartridge-Based Nucleic Acid Amplification Test / GeneXpert): Detects M. tuberculosis DNA AND rpoB gene mutations (Rifampicin resistance) in < 2 hours.',
                          'Gold standard culture: Liquid MGIT (7–14 days) vs solid Lowenstein-Jensen (4–8 weeks, rough tough buff colonies).',
                          'NTEP Drug-Sensitive TB: 2HRZE (Intensive, 56 days) + 4HRE (Continuation, 112 days) fixed-dose daily regimen.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-chest-xray-pa', 'img-cadaver-thorax'],
                    atlasTarget: {
                      structureId: 'lungs-tracheobronchial',
                      layerFocus: ['respiratory'],
                      caption: 'Identify upper lobe apical/posterior segments favored by obligate aerobic M. tuberculosis.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Ghon Focus vs Ranke Complex',
                        presentation: 'Subpleural calcified nodule in lower part of upper lobe / upper part of lower lobe plus calcified hilar nodes.',
                        anatomicalOrPhysiologicalBasis: 'Lymphatic spread from primary parenchymal Ghon focus to ipsilateral bronchopulmonary/hilar lymph nodes forms Ghon complex.',
                        managementFocus: 'Evaluate active vs latent disease; screen household contacts.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-mi63-1',
                        exam: 'NEET PG 2024',
                        question: 'Which gene mutation detected by GeneXpert MTB/RIF predicts Rifampicin resistance in >95% of cases?',
                        answer: 'rpoB gene mutation',
                        highYieldNote: 'Isoniazid resistance is mediated by katG (high-level) and inhA (low-level + ethionamide cross-resistance).',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-mi63-1',
                        stem: 'Why do reactivation tuberculosis lesions preferentially localize to the apicoposterior segments of the upper lobes?',
                        options: ['Higher blood flow and lower V/Q ratio', 'Highest alveolar PO2 (high V/Q ratio) and impaired lymphatic clearance', 'Direct aspiration from right main bronchus', 'Acidic pleural pH at lung apex'],
                        correctIndex: 1,
                        explanation: 'M. tuberculosis is an obligate aerobe; lung apices have the highest V/Q ratio and alveolar PO2 (~130 mmHg) with sluggish lymphatic drainage.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What concentration of sulfuric acid is used in ZN staining for M. tuberculosis vs M. leprae?',
                        expectedAnswer: '20% H2SO4 for M. tuberculosis; 5% H2SO4 for M. leprae (less acid-fast).',
                        examinerTip: 'Also know Auramine-Rhodamine fluorescent screening stain used in RNTCP/NTEP microscopy.',
                      },
                    ],
                    revisionPearls: [
                      'Bedaquiline (ATP synthase inhibitor) + Pretomanid + Linezolid + Moxifloxacin (BPaLM) for MDR-TB.',
                      'Pirazinamide acts best at acidic pH inside macrophage phagolysosomes.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-fmt',
        title: 'Forensic Medicine & Toxicology',
        nmcCode: 'FM',
        paperFocus: 'Medicolgal Autopsy, Thanatology & Clinical Toxicology',
        systems: [
          {
            id: 'sys-fmt-asphyxia',
            title: 'Mechanical Asphyxia & Toxicology',
            chapters: [
              {
                id: 'chap-hanging-strangulation',
                title: 'Hanging, Strangulation & Organophosphate Poisoning',
                topics: [
                  {
                    id: 'fmt-asphyxia-neck',
                    title: 'Antemortem vs Postmortem Hanging & Neck Compression Signs',
                    estimatedMinutes: 20,
                    learningObjectives: [
                      { code: 'FM5.2', text: 'Differentiate suicidal hanging from homicidal strangulation at medicolegal autopsy.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Ligature Mark & Internal Neck Findings',
                        summary: 'Careful neck dissection (bloodless layer-by-layer Prinsloo-Gordon technique) distinguishes hanging from ligature strangulation.',
                        keyPoints: [
                          'Hanging ligature mark: Oblique, incomplete (absent at knot), high up above thyroid cartilage, parchment-like.',
                          'Ligature strangulation: Horizontal, complete encircling mark, low down at/below thyroid cartilage, prominent subcutaneous bruising.',
                          'Salivary dribbling mark from angle of mouth opposite to knot is a definitive antemortem sign of hanging.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-cadaver-thorax'],
                    atlasTarget: {
                      structureId: 'lungs-tracheobronchial',
                      layerFocus: ['respiratory', 'skeletal'],
                      caption: 'Inspect laryngeal cartilages, hyoid bone, and cervical trachea relations.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Tardieu Spots & Neck Vessel Congestion',
                        presentation: 'Subpleural and subepicardial petechial hemorrhages alongside facial cyanosis.',
                        anatomicalOrPhysiologicalBasis: 'Venous return through internal jugular veins (2 kg force) is occluded earlier than carotid arteries (3.5 kg), raising capillary hydrostatic pressure.',
                        managementFocus: 'Document photographs with scale and preserve viscera/ligature knot intact without cutting through the knot.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-fm52-1',
                        exam: 'NEET PG 2023',
                        question: 'Which sign at autopsy is considered virtually pathognomonic of antemortem hanging?',
                        answer: 'Vertical salivary dribbling mark from the angle of the mouth opposite the knot',
                        highYieldNote: 'Requires active submandibular gland stimulation and gravity while the victim is alive and suspended.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-fm52-1',
                        stem: 'Fracture of the superior horn of the thyroid cartilage with an oblique, non-continuous parchmentized ligature mark high in the neck most strongly suggests:',
                        options: ['Manual throttling', 'Suicidal hanging', 'Ligature strangulation', 'Bansdola'],
                        correctIndex: 1,
                        explanation: 'Hanging classically fractures the greater cornu of hyoid or superior horn of thyroid cartilage, whereas throttling fractures the hyoid bone inwards (adduction fracture).',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'How should a forensic doctor remove a ligature from the neck of a hanging victim?',
                        expectedAnswer: 'Cut the noose away from the knot and tie the cut ends with string/wire, preserving the original knot intact for forensic examination.',
                        examinerTip: 'Never untie or cut through the knot.',
                      },
                    ],
                    revisionPearls: [
                      'Judicial hanging causes Hangman fracture: bilateral pars interarticularis fracture of C2 (Axis).',
                      'Amussat sign: transverse intimal tear of carotid artery in hanging.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'phase-3-part-1',
    yearLabel: 'Phase III Part 1 · 3rd Year MBBS',
    shortLabel: 'Phase III Part 1',
    stageType: 'Clinical & Community',
    description: 'Community medicine, national health programs, ophthalmology, and otorhinolaryngology (CM, OP, EN).',
    subjects: [
      {
        id: 'subj-psm',
        title: 'Community Medicine (PSM)',
        nmcCode: 'CM',
        paperFocus: 'Epidemiology, Screening, Immunization & National Programs',
        systems: [
          {
            id: 'sys-psm-epi',
            title: 'Epidemiology & Public Health Programs',
            chapters: [
              {
                id: 'chap-screening-uip',
                title: 'Diagnostic Screening Metrics & Universal Immunization Programme',
                topics: [
                  {
                    id: 'psm-epi-screening',
                    title: 'Sensitivity, Specificity, PPV, NPV & Cold Chain',
                    estimatedMinutes: 25,
                    learningObjectives: [
                      { code: 'CM7.5', text: 'Calculate and interpret sensitivity, specificity, predictive values, and likelihood ratios of screening tests.', domain: 'Skill', core: true },
                      { code: 'CM10.5', text: 'Describe the Universal Immunization Programme (UIP) schedule and cold chain equipment.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: '2×2 Contingency Metrics & Prevalence Dependence',
                        summary: 'Sensitivity and Specificity are intrinsic properties of a test; PPV and NPV depend strongly on disease prevalence.',
                        keyPoints: [
                          'Sensitivity = TP / (TP + FN) — rules OUT disease when negative (SnNOut).',
                          'Specificity = TN / (TN + FP) — rules IN disease when positive (SpPIn).',
                          'As prevalence rises -> PPV increases and NPV decreases.',
                          'UIP Cold Chain: +2°C to +8°C at ILR (Ice-Lined Refrigerator) in PHC; OPV is most heat-sensitive, BCG/HepB/DPT/TT are freeze-sensitive (shake test).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-osce-tray'],
                    atlasTarget: {
                      structureId: 'lungs-tracheobronchial',
                      layerFocus: ['respiratory'],
                      caption: 'Review respiratory droplet transmission dynamics for UIP vaccine-preventable diseases.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Shake Test for Freeze-Damaged Adsorbed Vaccines',
                        presentation: 'Suspected freezing of Pentavalent or Td vials during transport in vaccine carrier with unconditioned ice packs.',
                        anatomicalOrPhysiologicalBasis: 'Freezing breaks the aluminum adjuvant lattice, causing rapid flocculation and sedimentation compared to a control vial.',
                        managementFocus: 'If test vial sediments faster than intentionally frozen control, discard the batch.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-cm75-1',
                        exam: 'NEET PG 2024',
                        question: 'A screening test has 90% sensitivity and 95% specificity. If applied in a clinic population with higher disease prevalence than the general community, what happens to its Positive Predictive Value (PPV)?',
                        answer: 'PPV increases',
                        highYieldNote: 'Sensitivity and specificity remain unchanged by prevalence, whereas PPV increases with higher prevalence.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-cm75-1',
                        stem: 'Which vaccine in the Indian Universal Immunization Programme is strictly contraindicated from being frozen and is stored in the lower basket of an ILR away from the freezer?',
                        options: ['OPV', 'Pentavalent (DPT-HepB-Hib)', 'Measles-Rubella (lyophilized)', 'BCG (lyophilized)'],
                        correctIndex: 1,
                        explanation: 'Aluminum-adjuvanted vaccines (Pentavalent, DPT, TT/Td, HepB, IPV, PCV) are freeze-sensitive ("T-series" & HepB) and lose potency if frozen.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What is the VVM (Vaccine Vial Monitor) discard point?',
                        expectedAnswer: 'When the inner square matches or becomes darker than the outer reference circle (Stage 3 or Stage 4) -> discard immediately.',
                        examinerTip: 'VVM measures cumulative heat exposure, NOT freezing damage.',
                      },
                    ],
                    revisionPearls: [
                      'Open Vial Policy applies to OPV, DPT, HepB, TT, Pentavalent, IPV (usable up to 28 days if VVM valid and aseptic). Does NOT apply to BCG, MR, JE, Rotavirus.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-ent',
        title: 'Otorhinolaryngology (ENT)',
        nmcCode: 'EN',
        paperFocus: 'Otology, Rhinology & Laryngeal Airway Emergencies',
        systems: [
          {
            id: 'sys-ent-ear',
            title: 'Auditory & Laryngeal Anatomy/Clinics',
            chapters: [
              {
                id: 'chap-tuning-fork-tracheostomy',
                title: 'Tuning Fork Tests & Emergency Airway Management',
                topics: [
                  {
                    id: 'ent-auditory-rinne',
                    title: 'Rinne, Weber, ABC Tests & CSOM Complications',
                    estimatedMinutes: 22,
                    learningObjectives: [
                      { code: 'EN2.7', text: 'Perform and interpret tuning fork tests (Rinne, Weber, Absolute Bone Conduction) for hearing loss.', domain: 'Skill', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Tuning Fork Interpretation (512 Hz)',
                        summary: 'Distinguishes conductive (external/middle ear) from sensorineural (cochlea/CN VIII) pathology at bedside.',
                        keyPoints: [
                          'Normal: Rinne Positive (AC > BC), Weber central, ABC normal.',
                          'Conductive Loss (e.g. Otosclerosis, CSOM): Rinne Negative (BC > AC, needs >15–20 dB air-bone gap), Weber lateralizes to DISEASED ear.',
                          'Sensorineural Loss: Rinne Positive (AC > BC), Weber lateralizes to BETTER ear, ABC reduced.',
                          'False Negative Rinne: Severe unilateral SNHL where sound crosses skull via bone conduction to opposite healthy cochlea -> check Weber to unmask.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-osce-tray'],
                    atlasTarget: {
                      structureId: 'cranium-skull',
                      layerFocus: ['skeletal', 'nervous'],
                      caption: 'Examine temporal bone and skull base relations of middle/inner ear.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Carhart Notch in Otosclerosis',
                        presentation: 'Progressive bilateral conductive hearing loss in a young female worsening during pregnancy; tympanic membrane normal (or flamingo-pink Schwartze sign).',
                        anatomicalOrPhysiologicalBasis: 'Spongiotic fixation of stapes footplate in the oval window produces a characteristic dip in bone conduction at 2000 Hz.',
                        managementFocus: 'Stapedotomy with piston prosthesis or hearing aid.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-en27-1',
                        exam: 'NEET PG 2023',
                        question: 'At what frequency on pure tone audiometry is Carhart notch classically observed in otosclerosis?',
                        answer: '2000 Hz (2 kHz)',
                        highYieldNote: 'Contrast with Noise-Induced Hearing Loss (4000 Hz dip).',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-en27-1',
                        stem: 'Why is the 512 Hz tuning fork preferred over 128 Hz or 256 Hz for Rinne and Weber auditory testing?',
                        options: ['Lowest bone vibration sensation and minimal overtones', 'Produces loudest air conduction harmonics', 'Tests vestibular semicircular canals simultaneously', 'Resonates specifically with the stapes footplate'],
                        correctIndex: 0,
                        explanation: '512 Hz lies in the speech frequency range, decays slowly, and avoids tactile vibration artifacts seen with 128 Hz.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Name the boundaries of Macewen (suprameatal) triangle.',
                        expectedAnswer: 'Superiorly: Supramastoid crest; Anteriorly: Posterosuperior wall of external auditory canal; Posteriorly: Tangent to posterior wall of EAC. Deep to it lies the mastoid antrum (12–15 mm in adults).',
                        examinerTip: 'Essential ENT table viva landmark for cortical mastoidectomy.',
                      },
                    ],
                    revisionPearls: [
                      'Unsafe (atticoantral) CSOM with cholesteatoma -> marginal/attic perforation + foul-smelling discharge -> intracranial complications.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-ophthalmology',
        title: 'Ophthalmology',
        nmcCode: 'OP',
        paperFocus: 'Anterior Segment, Glaucoma & Neuro-Ophthalmology',
        systems: [
          {
            id: 'sys-oph-glaucoma',
            title: 'Ocular Hydrodynamics & Visual Pathway',
            chapters: [
              {
                id: 'chap-glaucoma-fundus',
                title: 'Angle-Closure vs Open-Angle Glaucoma & Fundoscopy',
                topics: [
                  {
                    id: 'oph-glaucoma-acute',
                    title: 'Acute Angle-Closure Crisis & Visual Field Defects',
                    estimatedMinutes: 20,
                    learningObjectives: [
                      { code: 'OP6.7', text: 'Diagnose and initiate emergency management for acute angle-closure glaucoma and interpret optic disc cupping.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Aqueous Humor Outflow & Acute Crisis',
                        summary: 'Aqueous produced by ciliary processes flows through pupil -> anterior chamber -> trabecular meshwork -> Canal of Schlemm (85%).',
                        keyPoints: [
                          'Acute angle-closure: Mid-dilated vertically oval unreactive pupil, stony-hard globe, corneal edema (colored halos), severe headache/vomiting.',
                          'POAG: Painless progressive peripheral visual field loss, CDR > 0.5 or asymmetry > 0.2, nasal step / arcuate scotoma.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-osce-tray', 'img-brain-mri-sagittal'],
                    atlasTarget: {
                      structureId: 'brain-cerebrum',
                      layerFocus: ['nervous'],
                      caption: 'Trace optic nerve, chiasm, and visual radiations to occipital calcarine cortex.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Emergency Medical Decompression of Acute Angle Closure',
                        presentation: 'Elderly hypermetropic woman develops severe unilateral eye pain and halos after sitting in a dark cinema.',
                        anatomicalOrPhysiologicalBasis: 'Pupillary block in shallow anterior chamber traps aqueous behind iris, bowing peripheral iris against trabecular meshwork.',
                        managementFocus: 'IV Mannitol + Acetazolamide + Topical Timolol + Pilocarpine (once IOP drops <40 mmHg), followed by definitive YAG laser peripheral iridotomy (both eyes).',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-op67-1',
                        exam: 'INI-CET Nov 2023',
                        question: 'Which topical anti-glaucoma drug is CONTRAINDICATED in acute inflammatory (uveitic) glaucoma?',
                        answer: 'Pilocarpine and Prostaglandin analogues (Latanoprost)',
                        highYieldNote: 'Pilocarpine worsens posterior synechiae and blood-aqueous barrier breakdown.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-op67-1',
                        stem: 'What is the definitive long-term procedure of choice for primary angle-closure glaucoma once acute IOP is controlled medically?',
                        options: ['Trabeculectomy', 'Nd:YAG laser peripheral iridotomy', 'Cyclocryotherapy', 'Pars plana vitrectomy'],
                        correctIndex: 1,
                        explanation: 'Laser peripheral iridotomy creates an alternate channel between posterior and anterior chambers, relieving pupillary block permanently.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'How do you identify glaucomatous optic neuropathy on direct ophthalmoscopy?',
                        expectedAnswer: 'Vertical cup-to-disc ratio > 0.5, thinning of neuroretinal rim (violation of ISNT rule), bayoneting of vessels, and peripapillary atrophy.',
                        examinerTip: 'Remember ISNT: Inferior ≥ Superior ≥ Nasal ≥ Temporal rim thickness in normal discs.',
                      },
                    ],
                    revisionPearls: [
                      'Topical prostaglandin analogues (Latanoprost) increase uveoscleral outflow -> iris hyperpigmentation & eyelash hypertrichosis.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'phase-3-part-2',
    yearLabel: 'Phase III Part 2 · Final Year MBBS',
    shortLabel: 'Phase III Part 2 (Clinical)',
    stageType: 'Clinical Specialties',
    description: 'Core final-year clinical reasoning, bedside diagnosis, surgical emergencies, obstetrics, and pediatrics (IM, SU, OG, PE).',
    subjects: [
      {
        id: 'subj-medicine',
        title: 'General Medicine',
        nmcCode: 'IM',
        paperFocus: 'Cardiology, Neurology, Pulmonology & Critical Care',
        systems: [
          {
            id: 'sys-med-cvs',
            title: 'Clinical Cardiology',
            chapters: [
              {
                id: 'chap-acs',
                title: 'Acute Coronary Syndrome (STEMI / NSTEMI)',
                topics: [
                  {
                    id: 'med-cvs-acs',
                    title: 'ECG Localization, Biomarkers & Reperfusion Strategy',
                    estimatedMinutes: 35,
                    learningObjectives: [
                      { code: 'IM1.12', text: 'Interpret 12-lead ECGs to localize myocardial ischemia/infarction and formulate door-to-balloon vs fibrinolysis decisions.', domain: 'Skill', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'STEMI Localization & Reperfusion Windows',
                        summary: 'Time is myocardium: rapid ECG triage within 10 minutes of first medical contact.',
                        keyPoints: [
                          'V1–V4: Anterior/Septal (LAD); I, aVL, V5–V6: Lateral (LCx); II, III, aVF: Inferior (RCA 85%).',
                          'Primary PCI preferred if first-medical-contact to device time ≤ 120 minutes; otherwise Tenecteplase/Alteplase fibrinolysis within 30 minutes (door-to-needle) if symptom onset < 12 hours.',
                          'Cardiac Troponin I/T rises at 3–4 hours, peaks at 24 hours, remains elevated 7–14 days (CK-MB normalizes in 48–72 hours -> detects reinfarction).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-ecg-stemi', 'img-heart-gross', 'img-chest-xray-pa'],
                    atlasTarget: {
                      structureId: 'heart-chambers',
                      layerFocus: ['cardiovascular'],
                      caption: 'Inspect LAD vs RCA anatomical territories on the 3D myocardium.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Post-MI Mechanical Complications (Days 3–7)',
                        presentation: 'Sudden cardiogenic shock with a new loud pansystolic murmur at left sternal border (VSD) vs apex radiating to axilla (papillary muscle rupture).',
                        anatomicalOrPhysiologicalBasis: 'Macrophage-mediated enzymatic liquefaction weakens necrotic myocardium maximally at days 3–5 prior to granulation collagen deposition.',
                        managementFocus: 'Bedside echocardiography, IABP afterload reduction, and emergent surgical repair.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-im112-1',
                        exam: 'NEET PG 2024',
                        question: 'A patient presents with inferior STEMI (ST elevation in II, III, aVF) with ST elevation in lead III > lead II and ST depression in V1–V2. Which additional ECG leads must be recorded immediately?',
                        answer: 'Right-sided leads (specifically V4R) and posterior leads (V7–V9)',
                        highYieldNote: 'ST elevation in III > II points to proximal RCA occlusion involving the right ventricle.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-im112-1',
                        stem: 'A 62-year-old diabetic develops crushing chest pain 4 days after an anterior STEMI that was initially thrombolyzed. Bedside exam reveals BP 78/50 mmHg and a new harsh holosystolic murmur at the apex. Most likely diagnosis?',
                        options: ['Dressler syndrome', 'Acute mitral regurgitation from papillary muscle rupture', 'Ventricular free wall aneurysm', 'Constrictive pericarditis'],
                        correctIndex: 1,
                        explanation: 'Days 3–5 post-MI carry peak risk of myocardial softening leading to papillary muscle rupture (apical holosystolic murmur + pulmonary edema) or VSD.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'State Sgarbossa criteria for diagnosing acute MI in the presence of Left Bundle Branch Block (LBBB).',
                        expectedAnswer: '(1) Concordant ST elevation ≥ 1 mm in any lead (5 pts); (2) Concordant ST depression ≥ 1 mm in V1–V3 (3 pts); (3) Discordant ST elevation ≥ 5 mm (or ST/S ratio ≤ -0.25 per modified Smith-Sgarbossa).',
                        examinerTip: 'Score ≥ 3 points has high specificity for acute coronary occlusion in LBBB.',
                      },
                    ],
                    revisionPearls: [
                      'MONA-B + Dual Antiplatelet + Statin + Anticoagulation, avoiding nitrates in RV MI or SBP < 90.',
                      'CK-MB is preferred to diagnose early reinfarction at day 4–7.',
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'sys-med-neuro',
            title: 'Clinical Neurology',
            chapters: [
              {
                id: 'chap-stroke',
                title: 'Acute Ischemic vs Hemorrhagic Stroke & Raised ICP',
                topics: [
                  {
                    id: 'med-neuro-stroke-icp',
                    title: 'Stroke Thrombolysis Window, Cushing Triad & Herniation',
                    estimatedMinutes: 30,
                    learningObjectives: [
                      { code: 'IM18.6', text: 'Differentiate ischemic vs hemorrhagic stroke on NCCT brain and initiate acute thrombolysis/ICP management.', domain: 'Skill', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Acute Stroke Triage & Monro-Kellie Doctrine',
                        summary: 'Immediate non-contrast CT head excludes hemorrhage before IV thrombolysis.',
                        keyPoints: [
                          'IV Alteplase (0.9 mg/kg) / Tenecteplase window: ≤ 4.5 hours from last known well; BP must be < 185/110 mmHg before lysis.',
                          'Mechanical thrombectomy window for large vessel occlusion (ICA/M1): up to 6–24 hours with salvageable penumbra.',
                          'Cushing triad (Hypertension with wide pulse pressure, Bradycardia, Irregular respiration) = brainstem compression from raised ICP.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-brain-mri-sagittal'],
                    atlasTarget: {
                      structureId: 'brain-cerebrum',
                      layerFocus: ['nervous', 'skeletal'],
                      recommendedPlane: 'sagittal',
                      caption: 'Inspect tentorial notch and foramen magnum herniation pathways.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Permissive Hypertension in Acute Ischemic Stroke',
                        presentation: 'Patient with acute right hemiplegia (not receiving thrombolysis) has BP 200/105 mmHg.',
                        anatomicalOrPhysiologicalBasis: 'Cerebral autoregulation is lost in the ischemic penumbra; CPP = MAP − ICP. Rapid BP lowering induces watershed infarction.',
                        managementFocus: 'Do not lower BP unless ≥ 220/120 mmHg (or ≥ 185/110 mmHg if thrombolysis candidate).',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-im186-1',
                        exam: 'INI-CET May 2024',
                        question: 'What is the maximum allowable blood pressure prior to administering IV Alteplase in an eligible patient with acute ischemic stroke?',
                        answer: '< 185 / 110 mmHg',
                        highYieldNote: 'Use IV Labetalol or Nicardipine to gently titrate below 185/110 mmHg before bolus.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-im186-1',
                        stem: 'Uncal (transtentorial) herniation caused by an expanding temporal hematoma classically compresses which two structures first, producing ipsilateral fixed dilated pupil and contralateral hemiparesis?',
                        options: ['CN VI and cerebellar tonsil', 'CN III and ipsilateral cerebral peduncle (corticospinal tract)', 'CN IV and dorsal columns', 'Posterior inferior cerebellar artery and medulla'],
                        correctIndex: 1,
                        explanation: 'Medial temporal uncus herniates over tentorium cerebelli, compressing ipsilateral CN III (parasympathetic fibers superficial -> mydriasis) and ipsilateral crus cerebri (decussates below -> contralateral hemiparesis).',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What is Kernohan notch phenomenon?',
                        expectedAnswer: 'False-localizing ipsilateral hemiparesis caused when uncal herniation shifts the midbrain against the opposite tentorial edge, compressing the contralateral cerebral peduncle.',
                        examinerTip: 'Classic neurology ward rounds question.',
                      },
                    ],
                    revisionPearls: [
                      'NCCT Head is first-line to rule out bleed; DWI-MRI is most sensitive within first hours for ischemic core.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-surgery',
        title: 'General Surgery',
        nmcCode: 'SU',
        paperFocus: 'Thoracic Trauma, Acute Abdomen & Surgical Anatomy',
        systems: [
          {
            id: 'sys-surg-thorax',
            title: 'Thoracic Trauma & Chest Drainage',
            chapters: [
              {
                id: 'chap-pneumothorax',
                title: 'Tension Pneumothorax, Hemothorax & ICD Insertion',
                topics: [
                  {
                    id: 'surg-thorax-pneumothorax',
                    title: 'ATLS Thoracic Emergencies & Safe Triangle of ICD',
                    estimatedMinutes: 25,
                    learningObjectives: [
                      { code: 'SU17.8', text: 'Identify tension pneumothorax clinically and demonstrate landmarks for needle decompression and intercostal tube drainage.', domain: 'Skill', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Immediate Clinical Diagnosis & Safe Triangle',
                        summary: 'Tension pneumothorax is a clinical diagnosis requiring immediate decompression BEFORE obtaining a chest X-ray.',
                        keyPoints: [
                          'Clinical signs: Respiratory distress, absent breath sounds, hyperresonance, tracheal deviation to opposite side, distended neck veins, hypotension.',
                          'Safe Triangle for ICD: Anterior border of latissimus dorsi, lateral border of pectoralis major, line superior to horizontal level of nipple (5th ICS), apex below axilla.',
                          'Insert tube directly OVER the upper border of the lower rib to avoid the intercostal neurovascular bundle (VAN: Vein–Artery–Nerve) in the subcostal groove.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-chest-xray-pa', 'img-cadaver-thorax'],
                    atlasTarget: {
                      structureId: 'thoracic-cage',
                      layerFocus: ['skeletal', 'respiratory'],
                      caption: 'Identify 4th/5th ICS safe triangle landmarks and subcostal neurovascular groove.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Massive Hemothorax Thoracotomy Criteria',
                        presentation: 'Blunt/penetrating chest injury draining 1600 mL blood immediately on ICD placement.',
                        anatomicalOrPhysiologicalBasis: 'Laceration of internal mammary, intercostal artery, or pulmonary hilum fails to tamponade spontaneously.',
                        managementFocus: 'Immediate chest drain output ≥ 1500 mL OR ongoing output > 200 mL/hr for 2–4 hours warrants urgent thoracotomy.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-su178-1',
                        exam: 'NEET PG 2024',
                        question: 'Per ATLS 10th edition guidelines, what is the preferred anatomical site for needle decompression of tension pneumothorax in adults?',
                        answer: '4th or 5th intercostal space, anterior to the midaxillary line (same as ICD site)',
                        highYieldNote: 'Updated from the older 2nd ICS midclavicular line due to thinner chest wall thickness laterally in adults (children remain 2nd ICS MCL).',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-su178-1',
                        stem: 'Which structure is NOT one of the three classical boundaries of the "Triangle of Safety" for intercostal chest tube insertion?',
                        options: ['Lateral border of pectoralis major', 'Anterior border of latissimus dorsi', 'Horizontal line at the level of the nipple (5th ICS)', 'Anterior border of serratus anterior'],
                        correctIndex: 3,
                        explanation: 'Serratus anterior forms the muscular floor traversed by the tube, not a peripheral border of the Triangle of Safety.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What indicates a functioning underwater-seal ICD system?',
                        expectedAnswer: 'Tidaling (oscillation of fluid column with respiration) and bubbling during coughing/expiration if air leak persists; tube kept below chest level.',
                        examinerTip: 'Never clamp a bubbling ICD — doing so converts a simple pneumothorax into a tension pneumothorax.',
                      },
                    ],
                    revisionPearls: [
                      'Subcostal groove order from superior to inferior: Vein, Artery, Nerve (VAN).',
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'sys-surg-abd',
            title: 'Gastrointestinal & Hepatobiliary Surgery',
            chapters: [
              {
                id: 'chap-acute-abdomen',
                title: 'Appendicitis, Perforation Peritonitis & Bowel Obstruction',
                topics: [
                  {
                    id: 'surg-abd-acute',
                    title: 'Acute Abdomen Localization & Surgical Landmarks',
                    estimatedMinutes: 25,
                    learningObjectives: [
                      { code: 'SU28.1', text: 'Correlate anatomical landmarks (McBurney point, Murphy sign, Calot triangle) with acute abdominal emergencies.', domain: 'Knowledge', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Visceral-to-Somatic Pain Shift & Vascular Watersheds',
                        summary: 'Embryological gut origin predicts initial referred visceral pain before localized parietal peritoneal inflammation.',
                        keyPoints: [
                          'Foregut -> Epigastric; Midgut (appendix) -> Periumbilical (T10) shifting to RIF (McBurney point: junction of lateral 1/3 and medial 2/3 of spinoumbilical line).',
                          'Perforated peptic ulcer: Sudden severe epigastric pain, board-like rigidity, pneumoperitoneum under right hemidiaphragm.',
                          'Alvarado Score (MANTRELS) ≥ 7 strongly favors acute appendicitis.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-liver-histology'],
                    atlasTarget: {
                      structureId: 'intestines-colon',
                      layerFocus: ['digestive'],
                      caption: 'Inspect cecum, ileocecal junction, colon haustra, and upper abdominal viscera.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Critical View of Safety in Laparoscopic Cholecystectomy',
                        presentation: 'Preventing common bile duct injury during cholecystectomy for acute cholecystitis.',
                        anatomicalOrPhysiologicalBasis: 'Clearing hepatocystic triangle (Calot triangle) of fat/fibrous tissue confirms only two structures (cystic duct + cystic artery) enter the gallbladder.',
                        managementFocus: 'Achieve Strasberg Critical View of Safety before clipping any duct.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-su281-1',
                        exam: 'INI-CET Nov 2023',
                        question: 'On erect chest X-ray, free intraperitoneal air under the right dome of the diaphragm is most commonly due to perforation of which site?',
                        answer: 'Anterior wall of the first part of the duodenum (peptic ulcer)',
                        highYieldNote: 'Posterior duodenal ulcer perforation erodes the gastroduodenal artery causing upper GI hemorrhage.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-su281-1',
                        stem: 'Which anatomical structure forms the superior boundary of the Triangle of Calot (cystohepatic triangle) as used clinically in biliary surgery?',
                        options: ['Cystic duct', 'Common hepatic duct', 'Inferior surface of the liver', 'Common bile duct'],
                        correctIndex: 2,
                        explanation: 'The surgical hepatocystic triangle is bounded by the cystic duct laterally, common hepatic duct medially, and inferior liver border superiorly.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Differentiate small bowel from large bowel obstruction on a supine abdominal radiograph.',
                        expectedAnswer: 'Small bowel: Central loops, valvulae conniventes completely crossing lumen, diameter 3–5 cm. Large bowel: Peripheral frame, incomplete haustra, diameter > 6 cm (>9 cm cecum = perforation risk).',
                        examinerTip: 'Mention rule of 3-6-9 (Small 3 cm, Large 6 cm, Cecum 9 cm).',
                      },
                    ],
                    revisionPearls: [
                      'MANTRELS: Migration, Anorexia, Nausea, Tenderness RIF (2), Rebound, Elevated temp, Leukocytosis (2), Shift to left.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'subj-obg',
        title: 'Obstetrics & Gynecology',
        nmcCode: 'OG',
        paperFocus: 'Pelvic Anatomy, Labor Mechanics & Obstetric Emergencies',
        systems: [
          {
            id: 'sys-obg-labor',
            title: 'Pelvic Floor, Pelvimetry & Normal Labor',
            chapters: [
              {
                id: 'chap-pelvimetry-labor',
                title: 'Female Pelvis, Obstetric Conjugate & Mechanism of Labor',
                topics: [
                  {
                    id: 'obg-pelvis-labor',
                    title: 'Gynecoid Pelvis, Station Landmarks & Cardinal Movements',
                    estimatedMinutes: 28,
                    learningObjectives: [
                      { code: 'OG13.1', text: 'Demonstrate pelvic diameters, stations relative to ischial spines, and cardinal movements of normal labor.', domain: 'Skill', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Pelvic Planes & Obstetric Conjugate',
                        summary: 'Fetal head traverses inlet (transverse oval), midpelvis (ischial spines, Station 0), and outlet (AP oval).',
                        keyPoints: [
                          'Obstetric conjugate (~10.5–11 cm) is the shortest inlet AP diameter; calculated as Diagonal Conjugate (~12.5 cm) minus 1.5–2 cm.',
                          'Interspinous diameter (10.5 cm) at ischial spines is the narrowest plane of the pelvis and defines Fetal Station 0.',
                          'Cardinal movements: Engagement -> Descent -> Flexion -> Internal Rotation -> Extension -> Restitution & External Rotation -> Expulsion.',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-pelvis-xray'],
                    atlasTarget: {
                      structureId: 'uterus-ovaries',
                      layerFocus: ['urogenital', 'skeletal'],
                      sexPreference: 'female',
                      caption: 'Switch to Female 3D Model to inspect gynecoid pelvic inlet, uterus, and ureteric relation.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Ureteric Injury ("Water Under the Bridge")',
                        presentation: 'Flank pain, fever, or watery vaginal leakage 5–10 days after difficult abdominal hysterectomy.',
                        anatomicalOrPhysiologicalBasis: 'The ureter passes directly INFERIOR to the uterine artery 1.5–2 cm lateral to the uterine cervix.',
                        managementFocus: 'Visualize ureteric course before clamping uterine vessels; investigate with CT urography.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-og131-1',
                        exam: 'NEET PG 2024',
                        question: 'What is the presenting diameter of the fetal skull in a well-flexed vertex presentation during normal labor?',
                        answer: 'Suboccipitobregmatic diameter (9.5 cm)',
                        highYieldNote: 'Deflexed (military) attitude presents occipitofrontal (11.5 cm); brow presents mentovertical (14 cm — cannot deliver vaginally).',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-og131-1',
                        stem: 'When the fetal head vertex reaches the level of the maternal ischial spines on per-vaginal examination, what is the recorded station?',
                        options: ['Station -2', 'Station 0 (Engaged)', 'Station +2', 'Station +4'],
                        correctIndex: 1,
                        explanation: 'The ischial spines define Station 0; each centimeter above is -1 to -5 and below is +1 to +5.',
                        difficulty: 'Prof',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'Which muscle forms the main support of the pelvic floor and rotates the fetal occiput anteriorly during internal rotation?',
                        expectedAnswer: 'Levator ani (specifically pubococcygeus and iliococcygeus).',
                        examinerTip: 'Know the "gutter" slope of levator ani directed anteriorly and medially.',
                      },
                    ],
                    revisionPearls: [
                      'AMTSL (Active Management of Third Stage of Labor): Oxytocin 10 IU IM within 1 min + Controlled cord traction + Uterine tone check.',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'internship',
    yearLabel: 'CRMI · Internship & OSCEs',
    shortLabel: 'Internship & OSCEs',
    stageType: 'CRMI / Internship',
    description: 'Practical ward procedures, ACLS resuscitation, diagnostic interpretation, and internship-ready clinical competencies.',
    subjects: [
      {
        id: 'subj-crmi-emergency',
        title: 'Emergency Medicine & Clinical Rotations',
        nmcCode: 'EM / CRMI',
        paperFocus: 'ACLS, ABG Interpretation, Ward Procedures & OSCEs',
        systems: [
          {
            id: 'sys-crmi-resus',
            title: 'Resuscitation & Diagnostic Ward Skills',
            chapters: [
              {
                id: 'chap-acls-abg',
                title: 'ACLS Cardiac Arrest Algorithms & Bedside Diagnostics',
                topics: [
                  {
                    id: 'crmi-osce-acls',
                    title: 'High-Quality CPR, Shockable vs Non-Shockable Rhythms & Ward Tray',
                    estimatedMinutes: 30,
                    learningObjectives: [
                      { code: 'CRMI.EM1', text: 'Lead initial ACLS resuscitation distinguishing VF/pVT from PEA/Asystole and execute reversible cause (5Hs/5Ts) checklist.', domain: 'Skill', core: true },
                    ],
                    concepts: [
                      {
                        heading: 'Shockable vs Non-Shockable Arrest Pathways',
                        summary: 'Uninterrupted chest compressions (100–120/min, depth 5–6 cm, full recoil) form the foundation of survival.',
                        keyPoints: [
                          'Shockable (VF / Pulseless VT): Immediate biphasic defibrillation (120–200 J) -> 2 min CPR -> Epinephrine 1 mg IV q3–5 min after 2nd shock -> Amiodarone 300 mg IV after 3rd shock.',
                          'Non-Shockable (Asystole / PEA): Never shock! Immediate CPR + Epinephrine 1 mg IV ASAP -> aggressively treat 5 Hs (Hypovolemia, Hypoxia, H+ acidosis, Hypo/Hyperkalemia, Hypothermia) and 5 Ts (Tension pneumothorax, Tamponade, Toxins, Thrombosis pulmonary/coronary).',
                        ],
                      },
                    ],
                    linkedImageIds: ['img-osce-tray', 'img-ecg-stemi', 'img-chest-xray-pa'],
                    atlasTarget: {
                      structureId: 'heart-chambers',
                      layerFocus: ['cardiovascular', 'respiratory'],
                      caption: 'Locate lower half of sternum for chest compressions and anterolateral defibrillator pad placement.',
                    },
                    clinicalCorrelations: [
                      {
                        title: 'Tension Pneumothorax as a Reversible Cause of PEA',
                        presentation: 'Trauma patient in PEA arrest with unilateral absent breath sounds and high bag-valve resistance.',
                        anatomicalOrPhysiologicalBasis: 'Mediastinal shift kinks vena cavae, abolishing venous return despite organized cardiac electrical activity.',
                        managementFocus: 'Immediate bilateral/ipsilateral needle or finger thoracostomy at 4th/5th ICS anterior axillary line.',
                      },
                    ],
                    pyqs: [
                      {
                        id: 'pyq-crmi-1',
                        exam: 'INI-CET / NEXT Clinical',
                        question: 'During resuscitation of Pulseless Electrical Activity (PEA), after initiating CPR and giving 1 mg IV Epinephrine, what is the single most critical intervention?',
                        answer: 'Identify and treat reversible causes (5 Hs and 5 Ts) — never defibrillate PEA',
                        highYieldNote: 'Point-of-care cardiac ultrasound during pulse checks (<10s) rapidly spots tamponade, hypovolemia, and massive PE.',
                      },
                    ],
                    mcqs: [
                      {
                        id: 'mcq-crmi-1',
                        stem: 'An intern is leading a code blue for refractory ventricular fibrillation after 3 shocks and epinephrine. Which antiarrhythmic bolus dose is indicated next?',
                        options: ['Amiodarone 300 mg IV push', 'Atropine 1 mg IV', 'Adenosine 6 mg rapid IV push', 'Digoxin 0.5 mg IV'],
                        correctIndex: 0,
                        explanation: 'ACLS recommends Amiodarone 300 mg IV/IO first dose (followed by 150 mg second dose if needed) or Lidocaine 1–1.5 mg/kg for refractory VF/pVT.',
                        difficulty: 'NEET PG',
                      },
                    ],
                    vivaQuestions: [
                      {
                        question: 'What is the waveform capnography (ETCO2) target indicating effective CPR compressions and ROSC?',
                        expectedAnswer: 'Maintain ETCO2 > 10 mmHg (ideally > 20 mmHg) during CPR; a sudden sustained jump to ≥ 35–40 mmHg indicates Return of Spontaneous Circulation (ROSC).',
                        examinerTip: 'ETCO2 < 10 mmHg signals inadequate compression depth or rescuer fatigue.',
                      },
                    ],
                    revisionPearls: [
                      'Compression-to-ventilation ratio without advanced airway = 30:2; with advanced airway = continuous compressions + 1 breath every 6 sec (10/min).',
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

export const OSCE_STATIONS: OSCEStation[] = [
  {
    id: 'osce-cvs-precordium',
    title: 'Cardiovascular Examination & Auscultation Station',
    department: 'General Medicine · Final Year OSCE',
    durationMinutes: 6,
    phase: 'Phase III Part 2 & CRMI',
    clinicalScenario: 'A 52-year-old male presents with exertional dyspnea. Perform a focused precordial examination and localize heart sounds.',
    candidateInstructions: 'Greet the patient, obtain verbal consent, position at 45 degrees, inspect, palpate apex beat/thrills, and auscultate the four valve areas.',
    checklist: [
      { step: 'Sanitize hands, introduce self, confirm patient identity & obtain consent', marks: 1, critical: true },
      { step: 'Expose chest appropriately and position patient at 45° supine angle', marks: 1, critical: true },
      { step: 'Inspect precordium from foot end and tangentially for apex impulse, scars (sternotomy), or visible pulsations', marks: 1, critical: false },
      { step: 'Palpate apex beat in 5th left ICS MCL using flat of palm then single fingertip, and feel for parasternal heave/thrills', marks: 2, critical: true },
      { step: 'Auscultate Mitral (bell & diaphragm), Tricuspid, Pulmonary, and Aortic areas while simultaneously palpating right carotid pulse for S1 timing', marks: 3, critical: true },
      { step: 'Perform dynamic maneuvers: Left lateral decubitus (MS rumble) and sitting forward in full expiration (AR)', marks: 2, critical: false },
    ],
    examinerViva: [
      {
        question: 'Why do you palpate the carotid artery while auscultating the heart?',
        expectedAnswer: 'To accurately distinguish S1 (coincides with carotid upstroke) from S2, especially during tachycardia.',
        examinerTip: 'Never palpate both carotids simultaneously.',
      },
    ],
    linkedImageId: 'img-osce-tray',
    linkedStructureId: 'heart-chambers',
  },
  {
    id: 'osce-ent-tuning-fork',
    title: 'Bedside Auditory Assessment (Rinne & Weber OSCE)',
    department: 'Otorhinolaryngology (ENT)',
    durationMinutes: 5,
    phase: 'Phase III Part 1',
    clinicalScenario: 'A 28-year-old woman reports progressive right-sided hearing loss for 1 year. Perform Rinne and Weber tests using a 512 Hz tuning fork.',
    candidateInstructions: 'Select the correct tuning fork from the tray, demonstrate proper activation without overtones, and interpret findings.',
    checklist: [
      { step: 'Select 512 Hz tuning fork (verify frequency stamp)', marks: 1, critical: true },
      { step: 'Strike gently on elbow/hypothenar eminence 1/3rd from tip to avoid clang overtones', marks: 1, critical: true },
      { step: 'Rinne AC: Hold prongs parallel 2 cm from external auditory canal, facing forward', marks: 2, critical: true },
      { step: 'Rinne BC: Place firm base on mastoid antrum (MacEwen triangle) and ask which is louder', marks: 2, critical: true },
      { step: 'Weber test: Place vibrating base firmly on midline forehead/vertex and ask lateralization', marks: 2, critical: true },
      { step: 'Correctly synthesize Rinne Negative + Weber lateralized to right = Right Conductive Hearing Loss', marks: 2, critical: true },
    ],
    examinerViva: [
      {
        question: 'What is the minimal air-bone gap required for a Rinne test to turn negative?',
        expectedAnswer: 'Approximately 15–20 dB conductive gap with a 512 Hz fork.',
        examinerTip: 'Mention masking the opposite ear if suspecting false-negative Rinne.',
      },
    ],
    linkedImageId: 'img-osce-tray',
    linkedStructureId: 'cranium-skull',
  },
  {
    id: 'osce-cxr-trauma',
    title: 'Systematic Chest X-Ray & Tension Pneumothorax Triage',
    department: 'General Surgery / Emergency Medicine',
    durationMinutes: 6,
    phase: 'Phase III Part 2 & CRMI',
    clinicalScenario: 'Examine a PA chest radiograph systematically using the ABCDE mnemonic and demonstrate the Safe Triangle landmarks for ICD placement.',
    candidateInstructions: 'Verify patient details/projection, inspect Airways, Breathing/Lung fields, Cardiac silhouette, Diaphragm, and Everything else (bones/lines).',
    checklist: [
      { step: 'Verify patient name, date, PA vs AP projection, rotation (clavicular heads equidistant from spinous process), and inspiration (6 anterior ribs)', marks: 2, critical: true },
      { step: 'Check Trachea midline position and carinal angle', marks: 1, critical: false },
      { step: 'Trace bilateral lung zones, vascular markings to periphery, and horizontal fissure', marks: 2, critical: true },
      { step: 'Measure Cardiothoracic Ratio (<0.50 on PA film) and check aortic knuckle', marks: 2, critical: false },
      { step: 'Verify sharp bilateral costophrenic and cardiophrenic angles and subdiaphragmatic air', marks: 2, critical: true },
      { step: 'State Triangle of Safety boundaries for chest drain insertion', marks: 1, critical: true },
    ],
    examinerViva: [
      {
        question: 'Why does an AP portable chest X-ray artificially magnify the cardiac silhouette?',
        expectedAnswer: 'Because the anterior heart lies farther from the posterior detector plate, increasing geometric divergence magnification.',
        examinerTip: 'Never diagnose cardiomegaly solely from an AP film.',
      },
    ],
    linkedImageId: 'img-chest-xray-pa',
    linkedStructureId: 'thoracic-cage',
  },
];
