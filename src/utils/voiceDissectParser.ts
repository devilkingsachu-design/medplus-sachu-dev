import { DissectionLayerId, MBBSSystemKey, OrganExplorationId } from '../types/medical';
import {
  GeminiSchemaType,
  generateGeminiJson,
  getGeminiApiKey,
} from './geminiClient';

export type VoiceDissectAction =
  | 'isolate_structure'
  | 'isolate_system'
  | 'organ_focus'
  | 'explode'
  | 'collapse_explode'
  | 'hide_layer'
  | 'show_layer'
  | 'peel'
  | 'reset';

export interface VoiceDissectResult {
  action: VoiceDissectAction;
  query: string;
  systemKey?: MBBSSystemKey;
  organFocus?: OrganExplorationId;
  layerId?: DissectionLayerId;
  explodeAmount?: number;
  clinicalTitle: string;
  clinicalCorrelation: string;
  examPearl: string;
  rawTranscript: string;
  usedGemini: boolean;
}

const VALID_SYSTEM_KEYS = new Set<MBBSSystemKey>([
  'skeletal',
  'muscular',
  'cardiovascular',
  'respiratory',
  'digestive',
  'nervous',
  'urinary',
  'reproductive',
  'endocrine',
  'lymphatic',
  'integumentary',
]);

const VALID_ORGAN_FOCUSES = new Set<OrganExplorationId>([
  'none',
  'heart',
  'lungs',
  'liver',
  'brain',
  'stomach-gi',
  'urinary',
  'urinary-male',
  'female-pelvis',
  'mammary',
  'lymphatic',
  'endocrine',
  'circle-of-willis',
  'brachial-plexus',
  'skull',
  'spine',
]);

const VALID_LAYER_IDS = new Set<DissectionLayerId>([
  'skin',
  'superficial-fascia',
  'deep-fascia',
  'superficial-muscles',
  'deep-muscles',
  'muscle-insertions',
  'arteries',
  'veins',
  'nerves',
  'bones-joints',
  'viscera',
  'lymphoid',
]);

/** Fast local intent & clinical correlation matcher (works instantly even offline). */
function parseLocally(rawTranscript: string): VoiceDissectResult {
  const t = rawTranscript.toLowerCase().trim();

  if (/\b(reset|restore|full body|show all|default view)\b/.test(t)) {
    return {
      action: 'reset',
      query: 'full body',
      clinicalTitle: 'Full Body Restored',
      clinicalCorrelation:
        'All standard anatomical layers (bones, muscles, viscera, blood vessels, nerves, and lymphatics) have been restored to baseline standing orientation.',
      examPearl: 'Always orient cross-sectional and 3D views in the standard anatomical position before naming relations.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(collapse|unexplode|assemble|put back|close view)\b/.test(t)) {
    return {
      action: 'collapse_explode',
      query: '',
      explodeAmount: 0,
      clinicalTitle: 'Anatomical Assembly Restored',
      clinicalCorrelation:
        'Structures have been re-assembled into native in-situ anatomical relationships.',
      examPearl: 'In-situ relations explain surgical access planes and neurovascular bundle compression syndromes.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(explode|exploded|separate|expand view|disperse)\b/.test(t)) {
    return {
      action: 'explode',
      query: '',
      explodeAmount: 0.72,
      clinicalTitle: 'Exploded Dissection View',
      clinicalCorrelation:
        'Anatomical structures are radially separated to reveal deep visceral relations, obscured bony landmarks, and neurovascular branching paths.',
      examPearl: 'Use exploded views to trace retroperitoneal relations and deep fascial compartments.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(peel|strip layer|remove outer)\b/.test(t)) {
    return {
      action: 'peel',
      query: '',
      clinicalTitle: 'Superficial Layer Peeled',
      clinicalCorrelation:
        'The outermost visible anatomical plane has been peeled back to expose deeper structures sequentially.',
      examPearl: 'Surgical dissection respects layered fascial planes from skin down to bone or viscus.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(brachial plexus|erb|klumpke)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'brachial plexus',
      organFocus: 'brachial-plexus',
      systemKey: 'nervous',
      clinicalTitle: 'Brachial Plexus (C5–T1)',
      clinicalCorrelation:
        'Formed by ventral rami of C5–T1, passing through the interscalene triangle into the axilla to supply the upper limb. Upper trunk (C5–C6) traction causes Erb–Duchenne palsy ("waiter\'s tip"), while lower trunk (C8–T1) injury causes Klumpke\'s palsy ("claw hand").',
      examPearl: 'Mnemonic for segments: "Read That Damn Cadaver Book" — Roots, Trunks, Divisions, Cords, Branches.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(circle of willis|cerebral arterial|berry aneurysm)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'circle of willis',
      organFocus: 'circle-of-willis',
      systemKey: 'cardiovascular',
      clinicalTitle: 'Circle of Willis',
      clinicalCorrelation:
        'Anastomotic arterial ring at the base of the brain linking internal carotid and vertebrobasilar circulations. Most common site of saccular (berry) aneurysms is the anterior communicating artery (ACom) junction.',
      examPearl: 'ACom aneurysm classically compresses the optic chiasm causing bitemporal hemianopia.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(brain|cerebrum|cerebellum|brainstem)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'brain',
      organFocus: 'brain',
      systemKey: 'nervous',
      clinicalTitle: 'Brain & Central Nervous System',
      clinicalCorrelation:
        'Houses cortical, subcortical, cerebellar, and brainstem centers. Middle cerebral artery (MCA) stroke classically causes contralateral face/arm-predominant weakness and aphasia if dominant hemisphere is involved.',
      examPearl: 'Lateral medullary (Wallenberg) syndrome follows PICA occlusion.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(skull|cranium|cranial fossa)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'skull',
      organFocus: 'skull',
      systemKey: 'skeletal',
      clinicalTitle: 'Skull & Cranium',
      clinicalCorrelation:
        'Protects the brain and houses cranial nerve foramina. Trauma to the pterion risks lacerating the middle meningeal artery, causing an acute epidural hematoma with a classic lucid interval.',
      examPearl: 'Battle sign and raccoon eyes indicate basilar skull fracture.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(spine|vertebral column|vertebrae)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'spine',
      organFocus: 'spine',
      systemKey: 'skeletal',
      clinicalTitle: 'Vertebral Column & Spine',
      clinicalCorrelation:
        'Posterolateral disc herniation most commonly occurs at L4–L5 or L5–S1, compressing the traversing nerve root. Cauda equina syndrome requires emergent surgical decompression.',
      examPearl: 'Spinal cord ends at L1–L2 in adults; lumbar puncture is safely performed at L3–L4 or L4–L5.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(stomach|gastric|duodenum|intestine|colon|bowel|gi tract)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'stomach',
      organFocus: 'stomach-gi',
      systemKey: 'digestive',
      clinicalTitle: 'Stomach & GI Tract',
      clinicalCorrelation:
        'Posterior gastric ulcer perforation can erode the splenic artery, while posterior duodenal ulcer perforation risks catastrophic gastroduodenal artery hemorrhage.',
      examPearl: 'Celiac trunk branches: Left Gastric, Splenic, Common Hepatic.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(heart|cardiac|ventricle|coronary|atrium|mitral|aortic valve)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'heart',
      organFocus: 'heart',
      clinicalTitle: 'Heart & Coronary Circulation',
      clinicalCorrelation:
        'The four-chambered muscular pump sits inside the middle mediastinum. Occlusion of the Left Anterior Descending (LAD, "widow-maker") artery produces anterior wall STEMI (V1–V4) with high risk of ventricular fibrillation.',
      examPearl: 'RCA supplies the SA node in ~60% and the AV node in ~85–90% of individuals.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(lung|lungs|bronch|trachea|pulmonary|pleura)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'lungs',
      organFocus: 'lungs',
      clinicalTitle: 'Lungs & Tracheobronchial Tree',
      clinicalCorrelation:
        'The right main bronchus is wider, shorter, and more vertical than the left—making it the most common site for aspirated foreign bodies. Knowledge of bronchopulmonary segments guides postural drainage and segmental resection.',
      examPearl: 'Right lung has 10 bronchopulmonary segments; left lung has 8–10 segments and the lingula.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(kidney|renal|ureter|bladder|nephron|urinary)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'kidney',
      organFocus: 'urinary',
      clinicalTitle: 'Kidneys & Urinary Tract',
      clinicalCorrelation:
        'Retroperitoneal bean-shaped organs lying from T12 to L3 (right slightly lower due to liver). Common sites of renal calculus impaction are the PUJ, pelvic brim (crossing iliac vessels), and UVJ.',
      examPearl: 'Anterior-to-posterior at the renal hilum: Vein, Artery, Pelvis (V–A–P).',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(liver|hepatic|biliary|gallbladder)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'liver',
      organFocus: 'liver',
      clinicalTitle: 'Liver & Hepatobiliary System',
      clinicalCorrelation:
        'Receives dual blood supply (~75% portal vein, ~25% hepatic artery). Divided into 8 functional Couinaud segments based on portal venous and hepatic venous planes for safe surgical resection.',
      examPearl: 'Calot\'s triangle boundaries: cystic duct, common hepatic duct, inferior liver edge — contains cystic artery.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(uterus|ovary|ovaries|fallopian|pelvis|cervix|adnexa)\b/.test(t)) {
    return {
      action: 'organ_focus',
      query: 'uterus',
      organFocus: 'female-pelvis',
      clinicalTitle: 'Female Pelvis, Uterus & Adnexa',
      clinicalCorrelation:
        'The uterine artery crosses superiorly over the ureter ("water under the bridge") ~1.5–2 cm lateral to the cervix—making ureteric injury a classic complication of hysterectomy.',
      examPearl: 'Most common site of ectopic pregnancy is the ampulla of the fallopian tube.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(hide|remove)\s+(muscle|muscles)\b/.test(t)) {
    return {
      action: 'hide_layer',
      query: 'muscles',
      layerId: 'superficial-muscles',
      clinicalTitle: 'Superficial Muscles Hidden',
      clinicalCorrelation:
        'Hiding superficial prime movers reveals deeper stabilizing muscles, neurovascular bundles, and bony landmarks.',
      examPearl: 'Deep muscular compartments are separated from superficial fascia by dense deep fascia.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(nerve|nerves|nervous|brain|spinal|sciatic|median|ulnar|radial|cranial)\b/.test(t)) {
    const specific = t.match(/\b(sciatic|median|ulnar|radial|vagus|femoral|facial|trigeminal|optic|phrenic|axillary|musculocutaneous)\b/)?.[1];
    if (specific) {
      return {
        action: 'isolate_structure',
        query: `${specific} nerve`,
        systemKey: 'nervous',
        clinicalTitle: `${specific[0].toUpperCase()}${specific.slice(1)} Nerve`,
        clinicalCorrelation: `Focused on the ${specific} nerve pathway. Tracing its anatomical course helps localize entrapment neuropathies, trauma sites, and distal sensory/motor deficits.`,
        examPearl: 'Always test both proximal and distal myotomes to distinguish root lesion from peripheral nerve palsy.',
        rawTranscript,
        usedGemini: false,
      };
    }
    return {
      action: 'isolate_system',
      query: 'nervous',
      systemKey: 'nervous',
      clinicalTitle: 'Nervous System Isolated',
      clinicalCorrelation:
        'Isolates central and peripheral neural pathways to map cranial nerves, plexuses, and major limb innervation cleanly.',
      examPearl: 'Upper motor neuron lesions produce spasticity and hyperreflexia; lower motor neuron lesions produce flaccid atrophy.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(bone|bones|skeleton|skeletal|skull|femur|humerus|spine|vertebra|rib|pelvis)\b/.test(t)) {
    const specific = t.match(/\b(femur|humerus|tibia|fibula|radius|ulna|clavicle|scapula|sternum|sacrum|mandible|frontal)\b/)?.[1];
    if (specific) {
      return {
        action: 'isolate_structure',
        query: specific,
        systemKey: 'skeletal',
        clinicalTitle: `${specific[0].toUpperCase()}${specific.slice(1)}`,
        clinicalCorrelation: `Focused on the ${specific}. Evaluating peri-articular landmarks, vascularity, and nearby nerves predicts classic fracture complications.`,
        examPearl: 'Check neurovascular status distal to every displaced long-bone fracture.',
        rawTranscript,
        usedGemini: false,
      };
    }
    return {
      action: 'isolate_system',
      query: 'skeletal',
      systemKey: 'skeletal',
      clinicalTitle: 'Skeletal System Isolated',
      clinicalCorrelation:
        'Displays osseous architecture, joints, and axial-appendicular alignment free of soft-tissue overlay.',
      examPearl: 'High-risk avascular necrosis bones: scaphoid, femoral head, talus, and lunate.',
      rawTranscript,
      usedGemini: false,
    };
  }

  if (/\b(artery|arteries|vein|veins|vascular|blood vessels|aorta|cardiovascular)\b/.test(t)) {
    const specific = t.match(/\b(aorta|carotid|subclavian|femoral|brachial|radial|jugular|vena cava)\b/)?.[1];
    return specific
      ? {
          action: 'isolate_structure',
          query: specific,
          systemKey: 'cardiovascular',
          clinicalTitle: `${specific[0].toUpperCase()}${specific.slice(1)}`,
          clinicalCorrelation: `Tracing the ${specific} helps identify pulse palpation sites, surgical clamping landmarks, and aneurysm or embolism risks.`,
          examPearl: 'Aortic dissection classically presents with tearing interscapular pain and pulse deficit.',
          rawTranscript,
          usedGemini: false,
        }
      : {
          action: 'isolate_system',
          query: 'cardiovascular',
          systemKey: 'cardiovascular',
          clinicalTitle: 'Cardiovascular System Isolated',
          clinicalCorrelation:
            'Reveals arterial and venous trunks alongside cardiac chambers for rapid vascular anatomy review.',
          examPearl: 'End-arteries lack effective collateral anastomoses — occlusion causes infarction.',
          rawTranscript,
          usedGemini: false,
        };
  }

  // Generic structure search fallback
  const stripped = t
    .replace(/\b(please|can you|show me|show|isolate|focus on|focus|zoom in on|zoom to|zoom|find|highlight|the|my|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    action: 'isolate_structure',
    query: stripped || t,
    clinicalTitle: stripped
      ? stripped.replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Structure Focus',
    clinicalCorrelation: `Searching loaded 3D anatomy meshes matching "${stripped || t}" to isolate its spatial relationships and landmarks.`,
    examPearl: 'Use Rotate and Explode together to inspect posterior and deep relations.',
    rawTranscript,
    usedGemini: false,
  };
}

/**
 * Parses a natural spoken 3D dissection command using Gemini (with instant local fallback).
 */
export async function parseVoiceDissectCommand(
  rawTranscript: string,
  catalogSampleNames?: string[]
): Promise<VoiceDissectResult> {
  const cleaned = rawTranscript.trim();
  const local = parseLocally(cleaned);

  if (!cleaned || !getGeminiApiKey()) {
    return local;
  }

  const schema = {
    type: GeminiSchemaType.OBJECT,
    properties: {
      action: { type: GeminiSchemaType.STRING },
      query: { type: GeminiSchemaType.STRING },
      systemKey: { type: GeminiSchemaType.STRING },
      organFocus: { type: GeminiSchemaType.STRING },
      layerId: { type: GeminiSchemaType.STRING },
      explodeAmount: { type: GeminiSchemaType.NUMBER },
      clinicalTitle: { type: GeminiSchemaType.STRING },
      clinicalCorrelation: { type: GeminiSchemaType.STRING },
      examPearl: { type: GeminiSchemaType.STRING },
    },
    required: ['action', 'query', 'clinicalTitle', 'clinicalCorrelation', 'examPearl'],
  };

  const sampleHint =
    catalogSampleNames && catalogSampleNames.length > 0
      ? `\nExample real mesh names in this 3D Atlas: ${catalogSampleNames.slice(0, 20).join(', ')}`
      : '';

  const prompt = `Convert this medical student's spoken 3D anatomy dissection command into a structured action and high-yield MBBS clinical correlation card.
Spoken command: "${cleaned}"
${sampleHint}

Allowed values:
- action: one of "isolate_structure", "isolate_system", "organ_focus", "explode", "collapse_explode", "hide_layer", "show_layer", "peel", "reset"
- systemKey (optional): one of "skeletal", "muscular", "cardiovascular", "respiratory", "digestive", "nervous", "urinary", "reproductive", "endocrine", "lymphatic", "integumentary"
- organFocus (optional): one of "none", "heart", "lungs", "liver", "brain", "stomach-gi", "urinary", "urinary-male", "female-pelvis", "mammary", "lymphatic", "endocrine", "circle-of-willis", "brachial-plexus", "skull", "spine"
- layerId (optional): one of "skin", "superficial-fascia", "deep-fascia", "superficial-muscles", "deep-muscles", "muscle-insertions", "arteries", "veins", "nerves", "bones-joints", "viscera", "lymphoid"
- explodeAmount (optional): 0 to 1
- query: short canonical anatomical search keyword(s) matching 3D meshes (e.g., "brachial", "heart", "sciatic nerve", "femur", "aortic arch")
- clinicalTitle: concise title (2–5 words)
- clinicalCorrelation: 2 crisp high-yield MBBS sentences explaining applied anatomy / pathology / surgical relation
- examPearl: 1 crisp NEET-PG / Prof exam takeaway sentence`;

  try {
    const { data } = await generateGeminiJson<Partial<VoiceDissectResult>>({
      contents: prompt,
      systemInstruction:
        'You are a precision 3D anatomy dissection controller for MBBS medical students. Return accurate structured JSON only.',
      responseSchema: schema,
      timeoutMs: 9000,
      maxRetriesPerModel: 0,
      maxOutputTokens: 320,
      temperature: 0.2,
    });

    const validActions = new Set<VoiceDissectAction>([
      'isolate_structure',
      'isolate_system',
      'organ_focus',
      'explode',
      'collapse_explode',
      'hide_layer',
      'show_layer',
      'peel',
      'reset',
    ]);

    const action: VoiceDissectAction =
      data.action && validActions.has(data.action) ? data.action : local.action;
    const systemKey =
      data.systemKey && VALID_SYSTEM_KEYS.has(data.systemKey)
        ? data.systemKey
        : local.systemKey;
    const organFocus =
      data.organFocus && VALID_ORGAN_FOCUSES.has(data.organFocus)
        ? data.organFocus
        : local.organFocus;
    const layerId =
      data.layerId && VALID_LAYER_IDS.has(data.layerId) ? data.layerId : local.layerId;

    return {
      action,
      query: (data.query || local.query).trim(),
      systemKey,
      organFocus,
      layerId,
      explodeAmount:
        typeof data.explodeAmount === 'number'
          ? Math.max(0, Math.min(1, data.explodeAmount))
          : local.explodeAmount,
      clinicalTitle: (data.clinicalTitle || local.clinicalTitle).trim(),
      clinicalCorrelation: (data.clinicalCorrelation || local.clinicalCorrelation).trim(),
      examPearl: (data.examPearl || local.examPearl).trim(),
      rawTranscript: cleaned,
      usedGemini: true,
    };
  } catch {
    return local;
  }
}
