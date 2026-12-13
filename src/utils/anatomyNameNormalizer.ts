export type NormalizedStructureCategory =
  | 'muscle'
  | 'nerve'
  | 'vessel'
  | 'organ'
  | 'lymphatic'
  | 'bone'
  | 'skin';

const LATIN_TERM_MAP: Record<string, string> = {
  // Anatomical types & prefixes
  musculus: 'Muscle',
  arteria: 'Artery',
  arteriae: 'Arteries',
  vena: 'Vein',
  venae: 'Veins',
  nervus: 'Nerve',
  nervi: 'Nerves',
  ligamentum: 'Ligament',
  os: 'Bone',
  ossa: 'Bones',
  nodus: 'Lymph Node',
  nodi: 'Lymph Nodes',
  lymphaticus: 'Lymphatic',
  lymphatici: 'Lymphatic',
  glandula: 'Gland',
  ductus: 'Duct',
  ganglion: 'Ganglion',
  plexus: 'Plexus',
  ramus: 'Branch',
  truncus: 'Trunk',
  arcus: 'Arch',
  sinus: 'Sinus',
  tendo: 'Tendon',
  aponeurosis: 'Aponeurosis',
  fascia: 'Fascia',
  bursa: 'Bursa',

  // Regions & adjectives
  femoralis: 'Femoral',
  femoris: 'Femoris',
  brachialis: 'Brachial',
  brachii: 'Brachii',
  antebrachialis: 'Antebrachial',
  radialis: 'Radial',
  ulnaris: 'Ulnar',
  medianus: 'Median',
  ischiadicus: 'Sciatic',
  tibialis: 'Tibial',
  fibularis: 'Fibular',
  peroneus: 'Fibular',
  peronealis: 'Fibular',
  axillaris: 'Axillary',
  subclavia: 'Subclavian',
  subclavius: 'Subclavius',
  carotis: 'Carotid',
  jugularis: 'Jugular',
  iliaca: 'Iliac',
  iliacus: 'Iliacus',
  renalis: 'Renal',
  hepatica: 'Hepatic',
  hepaticus: 'Hepatic',
  splenica: 'Splenic',
  lienalis: 'Splenic',
  gastrica: 'Gastric',
  mesenterica: 'Mesenteric',
  pulmonalis: 'Pulmonary',
  coronaria: 'Coronary',
  thoracica: 'Thoracic',
  thoracicus: 'Thoracic',
  abdominalis: 'Abdominal',
  pelvica: 'Pelvic',
  vertebralis: 'Vertebral',
  cervicalis: 'Cervical',
  lumbalis: 'Lumbar',
  sacralis: 'Sacral',
  glutealis: 'Gluteal',
  gluteus: 'Gluteus',
  poplitea: 'Popliteal',
  popliteus: 'Popliteus',
  plantaris: 'Plantar',
  palmaris: 'Palmar',
  digitalis: 'Digital',
  intercostalis: 'Intercostal',
  phrenicus: 'Phrenic',
  phrenica: 'Phrenic',
  vagus: 'Vagus',
  facialis: 'Facial',
  trigeminus: 'Trigeminal',
  opticus: 'Optic',
  oculomotorius: 'Oculomotor',
  trochlearis: 'Trochlear',
  abducens: 'Abducens',
  vestibulocochlearis: 'Vestibulocochlear',
  glossopharyngeus: 'Glossopharyngeal',
  accessorius: 'Accessory',
  hypoglossus: 'Hypoglossal',
  mandibularis: 'Mandibular',
  maxillaris: 'Maxillary',
  ophthalmica: 'Ophthalmic',
  ophthalmicus: 'Ophthalmic',
  cerebralis: 'Cerebral',
  cerebri: 'Cerebral',
  basilaris: 'Basilar',
  clavicularis: 'Clavicular',
  sternocleidomastoideus: 'Sternocleidomastoid',
  deltoideus: 'Deltoid',
  trapezius: 'Trapezius',
  pectoralis: 'Pectoralis',
  latissimus: 'Latissimus',
  dorsi: 'Dorsi',
  serratus: 'Serratus',
  supraspinatus: 'Supraspinatus',
  infraspinatus: 'Infraspinatus',
  subscapularis: 'Subscapularis',
  sartorius: 'Sartorius',
  gracilis: 'Gracilis',
  gastrocnemius: 'Gastrocnemius',
  soleus: 'Soleus',
  rectus: 'Rectus',
  obliquus: 'Oblique',
  transversus: 'Transversus',
  vastus: 'Vastus',
  saphena: 'Saphenous',
  cephalica: 'Cephalic',
  basilica: 'Basilic',
  azygos: 'Azygos',
  cava: 'Vena Cava',
  communis: 'Common',
  interna: 'Internal',
  internus: 'Internal',
  externa: 'External',
  externus: 'External',
  anterior: 'Anterior',
  posterior: 'Posterior',
  superior: 'Superior',
  inferior: 'Inferior',
  superficialis: 'Superficial',
  profunda: 'Deep',
  profundus: 'Deep',
  medialis: 'Medial',
  lateralis: 'Lateral',
  major: 'Major',
  minor: 'Minor',
  magna: 'Great',
  parva: 'Small',
  longus: 'Longus',
  brevis: 'Brevis',
  sinister: 'Left',
  sinistra: 'Left',
  dexter: 'Right',
  dextra: 'Right',
  uterina: 'Uterine',
  ovarica: 'Ovarian',
  pudenda: 'Pudendal',
  pudendus: 'Pudendal',
  obturatoria: 'Obturator',
  obturatorius: 'Obturator',
  inguinalis: 'Inguinal',
  axilla: 'Axillary',
};

const LOWERCASE_CONNECTORS = new Set(['of', 'and', 'with', 'in', 'to', 'the', 'at', 'by', 'for']);
const UPPERCASE_TOKENS = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'CN', 'SVC', 'IVC', 'LAD', 'LCX', 'RCA', 'ACA', 'MCA', 'PCA']);

function smartTitleWord(word: string, index: number): string {
  if (!word) return '';
  const upper = word.toUpperCase();
  if (UPPERCASE_TOKENS.has(upper)) return upper;
  const lower = word.toLowerCase();
  if (index > 0 && LOWERCASE_CONNECTORS.has(lower)) return lower;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Normalizes raw GLB / FMA / Latin node names (e.g. "m_biceps_brachii.001", "a_femoralis.l",
 * "n_medianus_r", "(Deep branch of transverse cervical artery).l") into clean English medical titles.
 */
export function normalizeAnatomicalName(rawInput: string): {
  displayName: string;
  baseName: string;
  side: 'left' | 'right' | 'midline';
  attachmentKind?: 'Origin' | 'Insertion';
} {
  let s = (rawInput || '').trim();
  if (!s) {
    return { displayName: 'Anatomical Structure', baseName: 'Anatomical Structure', side: 'midline' };
  }

  // Strip GLB/NIH prefixes and Blender duplicate/export suffixes
  s = s.replace(/^VH_[MF]_/i, '');
  s = s.replace(/\.(?:ol|or|el|er|l|r|j|g)?\.0*\d+$/i, (m) => {
    const sideOnly = m.replace(/\.0*\d+$/, '');
    return sideOnly;
  });
  s = s.replace(/\.\d{2,4}$/g, '');
  s = s.replace(/(?:_mesh|_geo|_node|_\d+)$/gi, '');

  let attachmentKind: 'Origin' | 'Insertion' | undefined;
  let side: 'left' | 'right' | 'midline' = 'midline';

  if (/\.(ol|or)$/i.test(s)) {
    attachmentKind = 'Origin';
    side = /\.ol$/i.test(s) ? 'left' : 'right';
    s = s.replace(/\.(ol|or)$/i, '');
  } else if (/\.(el|er)$/i.test(s)) {
    attachmentKind = 'Insertion';
    side = /\.el$/i.test(s) ? 'left' : 'right';
    s = s.replace(/\.(el|er)$/i, '');
  } else if (/\.l$/i.test(s) || /(?:^|_)left$/i.test(s) || /_l$/i.test(s)) {
    side = 'left';
    s = s.replace(/\.l$/i, '').replace(/_left$/i, '').replace(/_l$/i, '');
  } else if (/\.r$/i.test(s) || /(?:^|_)right$/i.test(s) || /_r$/i.test(s)) {
    side = 'right';
    s = s.replace(/\.r$/i, '').replace(/_right$/i, '').replace(/_r$/i, '');
  } else if (/\.j$/i.test(s) || /\.g$/i.test(s)) {
    s = s.replace(/\.(j|g)$/i, '');
  }

  // Remove outer parentheses around entire raw name like "(Biceps brachii).l"
  s = s.trim();
  if (s.startsWith('(') && s.endsWith(')')) {
    const inner = s.slice(1, -1).trim();
    if (!inner.includes('(') && !inner.includes(')')) {
      s = inner;
    }
  }

  // Detect abbreviated Latin type prefixes like m_, a_, v_, n_, lig_, nod_, os_
  let prefixNoun: string | null = null;
  const prefixMatch = s.match(/^(m|mm|a|aa|v|vv|n|nn|lig|nod|os)[_.\s]+(.+)$/i);
  if (prefixMatch) {
    const p = prefixMatch[1].toLowerCase();
    s = prefixMatch[2];
    if (p === 'm' || p === 'mm') prefixNoun = '';
    else if (p === 'a' || p === 'aa') prefixNoun = p === 'aa' ? 'Arteries' : 'Artery';
    else if (p === 'v' || p === 'vv') prefixNoun = p === 'vv' ? 'Veins' : 'Vein';
    else if (p === 'n' || p === 'nn') prefixNoun = p === 'nn' ? 'Nerves' : 'Nerve';
    else if (p === 'lig') prefixNoun = 'Ligament';
    else if (p === 'nod') prefixNoun = 'Lymph Nodes';
    else if (p === 'os') prefixNoun = 'Bone';
  }

  // Replace underscores & extra spaces
  s = s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Handle Latin multi-word phrases before token translation
  const lowerFull = s.toLowerCase();
  if (lowerFull === 'vena cava superior' || lowerFull === 'cava superior') s = 'Superior Vena Cava';
  else if (lowerFull === 'vena cava inferior' || lowerFull === 'cava inferior') s = 'Inferior Vena Cava';
  else if (lowerFull === 'vena saphena magna' || lowerFull === 'saphena magna') s = 'Great Saphenous';
  else if (lowerFull === 'vena saphena parva' || lowerFull === 'saphena parva') s = 'Small Saphenous';
  else if (lowerFull === 'vena jugularis interna' || lowerFull === 'jugularis interna') s = 'Internal Jugular';
  else if (lowerFull === 'vena jugularis externa' || lowerFull === 'jugularis externa') s = 'External Jugular';
  else if (lowerFull === 'arteria carotis communis' || lowerFull === 'carotis communis') s = 'Common Carotid';
  else if (lowerFull === 'arteria carotis interna' || lowerFull === 'carotis interna') s = 'Internal Carotid';
  else if (lowerFull === 'arteria carotis externa' || lowerFull === 'carotis externa') s = 'External Carotid';
  else if (lowerFull === 'mesenterica superior') s = 'Superior Mesenteric';
  else if (lowerFull === 'mesenterica inferior') s = 'Inferior Mesenteric';
  else if (lowerFull === 'thoracica interna') s = 'Internal Thoracic';
  else if (lowerFull === 'iliaca communis') s = 'Common Iliac';
  else if (lowerFull === 'iliaca interna') s = 'Internal Iliac';
  else if (lowerFull === 'iliaca externa') s = 'External Iliac';
  else if (lowerFull === 'tibialis anterior') s = 'Anterior Tibial';
  else if (lowerFull === 'tibialis posterior') s = 'Posterior Tibial';
  else if (lowerFull === 'fibularis communis' || lowerFull === 'peroneus communis') s = 'Common Fibular';
  else if (lowerFull === 'fibularis profundus' || lowerFull === 'peroneus profundus') s = 'Deep Fibular';
  else if (lowerFull === 'fibularis superficialis' || lowerFull === 'peroneus superficialis') s = 'Superficial Fibular';
  else if (lowerFull === 'profunda femoris') s = 'Profunda Femoris';
  else if (lowerFull === 'profunda brachii') s = 'Profunda Brachii';
  else if (lowerFull === 'truncus coeliacus') s = 'Celiac Trunk';
  else if (lowerFull === 'plexus brachialis') s = 'Brachial Plexus';
  else if (lowerFull === 'nervus ischiadicus') s = 'Sciatic Nerve';
  else {
    // Translate Latin tokens while keeping English medical terms intact
    const rawTokens = s.split(' ');
    const mappedTokens: string[] = [];
    for (let i = 0; i < rawTokens.length; i++) {
      const tok = rawTokens[i];
      const stripped = tok.replace(/[(),]/g, '').toLowerCase();
      if (LATIN_TERM_MAP[stripped]) {
        const mapped = LATIN_TERM_MAP[stripped];
        // Reorder leading Latin noun ("Arteria Femoralis" -> "Femoral Artery")
        if (
          i === 0 &&
          (mapped === 'Artery' ||
            mapped === 'Arteries' ||
            mapped === 'Vein' ||
            mapped === 'Veins' ||
            mapped === 'Nerve' ||
            mapped === 'Nerves' ||
            mapped === 'Ligament' ||
            mapped === 'Muscle')
        ) {
          if (!prefixNoun && mapped !== 'Muscle') {
            prefixNoun = mapped;
          }
          continue;
        }
        mappedTokens.push(mapped);
      } else {
        mappedTokens.push(tok);
      }
    }
    s = mappedTokens.join(' ');
  }

  // Reorder trailing Latin modifiers into English adjective-first order (e.g. "Saphenous Great" -> "Great Saphenous")
  const rawTokenList = s.split(' ').filter(Boolean);
  const LEADING_MODIFIERS = new Set([
    'Anterior',
    'Posterior',
    'Superior',
    'Inferior',
    'Superficial',
    'Deep',
    'Medial',
    'Lateral',
    'Common',
    'Internal',
    'External',
    'Great',
    'Small',
  ]);
  if (
    rawTokenList.length === 2 &&
    LEADING_MODIFIERS.has(rawTokenList[1]) &&
    !LEADING_MODIFIERS.has(rawTokenList[0])
  ) {
    rawTokenList.reverse();
  }

  const tokens = rawTokenList;
  if (prefixNoun && !tokens.some((t) => /^(artery|arteries|vein|veins|nerve|nerves|ligament|bone|node|nodes|trunk|plexus)$/i.test(t))) {
    tokens.push(prefixNoun);
  }

  // Format tokens with clean medical casing
  const formatted = tokens
    .map((tok, idx) => {
      if (tok.startsWith('(') && tok.endsWith(')')) {
        const inside = tok.slice(1, -1);
        return `(${smartTitleWord(inside, idx)})`;
      }
      return smartTitleWord(tok, idx);
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const baseName = formatted || 'Anatomical Structure';
  const sideLabel = side === 'left' ? 'Left' : side === 'right' ? 'Right' : null;
  const suffixParts = [attachmentKind, sideLabel].filter(Boolean);
  const displayName =
    suffixParts.length > 0 && !new RegExp(`\\(${sideLabel ?? ''}\\)$`, 'i').test(baseName)
      ? `${baseName} (${suffixParts.join(' · ')})`
      : baseName;

  return {
    displayName,
    baseName,
    side,
    attachmentKind,
  };
}
