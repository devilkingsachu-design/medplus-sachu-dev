export type HistologyModuleId =
  | 'epithelium'
  | 'cartilage'
  | 'bone'
  | 'muscles'
  | 'lymph';

export interface HistologySlideCard {
  id: string;
  slideNumber: string;
  title: string;
  example: string;
  tissueType: string;
  stainAndMag: string;
  pageNumber: number;
  brief: string;
  commonSites?: string;
  features: string[];
  functions: string[];
  howToSpotIt: string;
  keyClues: string[];
  examTip?: string;
}

export interface HistologyComparisonTable {
  title: string;
  subtitle: string;
  headers: string[];
  rows: string[][];
  summaryTip?: string;
}

export interface HistologyModule {
  id: HistologyModuleId;
  tabLabel: string;
  title: string;
  subtitle: string;
  pdfUrl: string;
  downloadFilename: string;
  pageCount: number;
  stainSummary: string;
  accentColor: string;
  slides: HistologySlideCard[];
  comparison: HistologyComparisonTable;
}

export const HISTOLOGY_MODULES: HistologyModule[] = [
  {
    id: 'epithelium',
    tabLabel: 'Epithelium',
    title: 'Epithelial Tissues Atlas',
    subtitle: '11 H&E stained sections • Features, functions & spotting tips',
    pdfUrl: '/slides/Histology_Epithelium_Atlas.pdf',
    downloadFilename: 'Histology_Epithelium_Atlas.pdf',
    pageCount: 13,
    stainSummary: 'H&E Stained • 10x / 40x',
    accentColor: 'purple',
    slides: [
      {
        id: 'epi-01',
        slideNumber: '01',
        title: 'Endothelium',
        example: 'Medium-sized artery',
        tissueType: 'Simple squamous epithelium',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 2,
        brief: 'Single layer of flat cells lining blood vessels, the heart, and lymphatics.',
        features: [
          'Thin, flat endothelial cells line the lumen; nuclei bulge slightly into it.',
          'Just beneath, a bright pink, wavy (scalloped) band is the internal elastic lamina.',
          'Deeper layers show smooth muscle with spindle-shaped nuclei (tunica media).',
        ],
        functions: [
          'Smooth, non-sticky surface that keeps blood flowing without clotting.',
          'Selective permeability and exchange between blood and tissue.',
          'Releases vasoactive substances (e.g. nitric oxide) that control vessel tone.',
        ],
        howToSpotIt:
          'Follow the wavy pink line at the lumen edge — the thin endothelium sits right on top of it.',
        keyClues: ['flat luminal cells', 'wavy internal elastic lamina', 'tunica media smooth muscle'],
      },
      {
        id: 'epi-02',
        slideNumber: '02',
        title: 'Ciliated Columnar Epithelium',
        example: 'Fallopian tube',
        tissueType: 'Simple columnar, ciliated',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 3,
        brief: 'Single layer of tall cells bearing cilia on the free surface.',
        features: [
          'Mucosa is thrown into many branching longitudinal folds (plicae), giving a maze-like pattern.',
          'Tall columnar cells with cilia are mixed with non-ciliated secretory (peg) cells.',
          'Loose connective tissue core (lamina propria) with small blood vessels.',
        ],
        functions: [
          'Cilia beat towards the uterus and move the ovum or zygote along the tube.',
          'Peg cells secrete fluid that nourishes the ovum and sperm.',
        ],
        howToSpotIt:
          'Look for the highly folded, branching lining with dark oval nuclei lined up along the edges.',
        keyClues: ['branching mucosal plicae', 'cilia + peg cells', 'maze-like lumen'],
      },
      {
        id: 'epi-03',
        slideNumber: '03',
        title: 'Simple Cuboidal Epithelium',
        example: 'Thyroid gland',
        tissueType: 'Simple cuboidal',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 4,
        brief: 'Single layer of cube-shaped cells with round, central nuclei.',
        features: [
          'Round follicles lined by cuboidal follicular cells.',
          'Follicle lumen is filled with pink colloid (edge scalloping is a fixation artefact).',
          'Thin connective tissue with capillaries lies between follicles.',
        ],
        functions: [
          'Follicular cells make and store thyroid hormones (T3 and T4) bound to thyroglobulin in the colloid.',
          'Cuboidal cells in other sites are mainly secretory or absorptive.',
        ],
        howToSpotIt: 'Pink colloid-filled circles surrounded by a ring of small dark nuclei = thyroid follicles.',
        keyClues: ['round follicles', 'pink colloid', 'ring of cuboidal nuclei'],
      },
      {
        id: 'epi-04',
        slideNumber: '04',
        title: 'Simple Squamous Epithelium',
        example: 'Alveoli of lung',
        tissueType: 'Simple squamous',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 5,
        brief: 'Single layer of thin, flat cells.',
        features: [
          'Large, thin-walled, empty air spaces (alveoli) give a honeycomb or foam-like look.',
          'Walls (interalveolar septa) are lined by very flat type I pneumocytes; epithelial nuclei are sparse.',
          'Dark pigment-laden dust cells (alveolar macrophages) may be seen in the septa.',
        ],
        functions: [
          'Allows rapid diffusion of oxygen and carbon dioxide across the thin air-blood barrier.',
          'Squamous lining elsewhere also reduces friction (e.g. mesothelium).',
        ],
        howToSpotIt: 'Many clear round spaces separated by thin walls = alveoli.',
        keyClues: ['honeycomb air spaces', 'thin interalveolar septa', 'sparse flat nuclei'],
      },
      {
        id: 'epi-05',
        slideNumber: '05',
        title: 'Stratified Squamous Keratinized',
        example: 'Thick skin',
        tissueType: 'Stratified squamous, keratinized',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 6,
        brief: 'Many layers of cells; the surface cells are flat, dead, and filled with keratin.',
        features: [
          'Top: a thick, pink, flaky layer without nuclei = stratum corneum.',
          'Beneath it: stratum lucidum, granulosum (dark granules), spinosum, and basale.',
          'Dermis below, with finger-like dermal papillae pushing into the epidermis.',
        ],
        functions: [
          'Protects against abrasion, water loss, microbes, and chemicals.',
          'Basal cells keep dividing to replace surface cells.',
        ],
        howToSpotIt: 'A thick pink acellular band at the top — no nuclei — means keratinized.',
        keyClues: ['thick pink stratum corneum', 'no surface nuclei', 'dermal papillae'],
      },
      {
        id: 'epi-06',
        slideNumber: '06',
        title: 'Stratified Squamous Non-keratinized',
        example: 'Oesophagus',
        tissueType: 'Stratified squamous, non-keratinized',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 7,
        brief: 'Many layers of cells; the surface cells are flat but still have nuclei.',
        features: [
          'Basal cells are cuboidal or columnar, middle cells are polygonal, surface cells are flattened.',
          'No keratin layer; surface cells keep their nuclei and stay moist.',
          'Deeper wall: lamina propria, muscularis mucosae, submucosa with glands, then muscle.',
        ],
        functions: [
          'Resists wear and tear from swallowed food while staying moist.',
          'Found on other wet surfaces: mouth, pharynx, vagina, anal canal.',
        ],
        howToSpotIt:
          'In this field the deeper wall (connective tissue and muscle bundles) dominates — move to the lumen edge to see the epithelium.',
        keyClues: ['nucleated flat surface cells', 'no keratin band', 'submucosal glands'],
      },
      {
        id: 'epi-07',
        slideNumber: '07',
        title: 'Simple Columnar Epithelium',
        example: 'Gall bladder',
        tissueType: 'Simple columnar',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 8,
        brief: 'Single layer of tall, narrow cells with oval basal nuclei.',
        features: [
          'Mucosa forms folds; the lining is tall columnar cells with a thin brush border.',
          'No goblet cells in the lining.',
          'Lamina propria, then smooth muscle and connective tissue — no muscularis mucosae or submucosa.',
        ],
        functions: [
          'Absorbs water and salts to concentrate and store bile.',
          'Columnar cells elsewhere are specialised for absorption and secretion.',
        ],
        howToSpotIt: 'Neat palisade of tall cells on folds, with no goblet cells and no submucosa.',
        keyClues: ['tall palisade cells', 'no goblet cells', 'no muscularis mucosae'],
      },
      {
        id: 'epi-08',
        slideNumber: '08',
        title: 'Cuboidal Epithelium',
        example: 'Mixed salivary gland',
        tissueType: 'Cuboidal epithelium (ducts and acini)',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 9,
        brief: 'Cube-shaped cells forming ducts and secretory units.',
        features: [
          'Round ducts with a clear central lumen are lined by cuboidal cells.',
          'Mucous acini are pale and foamy with flattened nuclei pushed to the base.',
          'Serous acini are darker and granular with round nuclei; serous cells can cap mucous acini as demilunes.',
        ],
        functions: [
          'Secretes saliva: mucus for lubrication and enzymes (e.g. amylase) for digestion.',
          'Ducts modify and carry saliva to the mouth.',
        ],
        howToSpotIt: 'Pale = mucous, dark purple = serous, ring with open space = duct.',
        keyClues: ['pale foamy mucous acini', 'dark serous demilunes', 'open cuboidal ducts'],
      },
      {
        id: 'epi-09',
        slideNumber: '09',
        title: 'Trachea',
        example: 'Trachea',
        tissueType: 'Pseudostratified ciliated columnar with goblet cells',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 10,
        brief: 'Appears stratified, but every cell touches the basement membrane.',
        features: [
          'Nuclei lie at different heights, giving a false layered look.',
          'Cilia on the surface and pale goblet cells among the columnar cells.',
          'Thick basement membrane, then lamina propria with seromucous glands; hyaline cartilage lies deeper.',
        ],
        functions: [
          'Mucociliary escalator: goblet cells trap dust and microbes, cilia sweep the mucus upwards.',
          'Cartilage rings keep the airway open.',
        ],
        howToSpotIt: 'Fuzzy cilia on top plus goblet cells, with nuclei in staggered rows.',
        keyClues: ['staggered nuclei', 'fuzzy cilia', 'pale goblet cells', 'thick basement membrane'],
      },
      {
        id: 'epi-10',
        slideNumber: '10',
        title: 'Urinary Bladder',
        example: 'Urinary bladder',
        tissueType: 'Transitional epithelium (urothelium)',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 11,
        brief: 'Several layers of cells that change shape when stretched.',
        features: [
          'Basal cells are small, intermediate cells are polygonal or pear-shaped.',
          'Surface umbrella (dome) cells are large and rounded, sometimes with two nuclei.',
          'Lamina propria and thick smooth muscle (detrusor) beneath.',
        ],
        functions: [
          'Stretches as the bladder fills; thickness changes from about 5–6 layers (relaxed) to 2–3 (stretched).',
          'Forms an impermeable barrier against urine.',
        ],
        howToSpotIt: 'Domed surface cells that bulge into the lumen are the key sign.',
        keyClues: ['umbrella / dome cells', 'occasionally binucleated', 'detrusor smooth muscle'],
      },
      {
        id: 'epi-11',
        slideNumber: '11',
        title: 'Serous Salivary Gland',
        example: 'Serous salivary gland (e.g. parotid)',
        tissueType: 'Serous acini with duct lining (cuboidal)',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 12,
        brief: 'Secretory units made of protein-secreting pyramidal cells.',
        features: [
          'Dense, dark purple, grape-like clusters of serous acini with small lumens.',
          'Round nuclei at the base; granular cytoplasm packed with secretory granules.',
          'Ducts with a larger open lumen are lined by cuboidal cells; empty fat cells lie between lobules.',
        ],
        functions: [
          'Produces watery, enzyme-rich saliva (amylase) that begins carbohydrate digestion.',
          'Duct system carries and modifies the secretion.',
        ],
        howToSpotIt: 'Uniformly dark acini with no pale mucous cells, plus fat spaces.',
        keyClues: ['dark purple serous acini', 'no mucous cells', 'interlobular adipocytes'],
      },
    ],
    comparison: {
      title: 'Quick Revision Table — Epithelial Tissues',
      subtitle: 'All 11 slides at a glance (PDF Page 13)',
      headers: ['#', 'Tissue / Type', 'Classic Example', 'Main Function'],
      rows: [
        ['1', 'Simple squamous epithelium', 'Medium-sized artery', 'Non-stick lining, exchange, vessel tone'],
        ['2', 'Simple columnar, ciliated', 'Fallopian tube', 'Moves ovum with cilia'],
        ['3', 'Simple cuboidal', 'Thyroid gland', 'Makes and stores thyroid hormone'],
        ['4', 'Simple squamous', 'Alveoli of lung', 'Gas exchange'],
        ['5', 'Stratified squamous, keratinized', 'Thick skin', 'Protection, waterproofing'],
        ['6', 'Stratified squamous, non-keratinized', 'Oesophagus', 'Protection from abrasion, stays moist'],
        ['7', 'Simple columnar', 'Gall bladder', 'Absorbs water, concentrates bile'],
        ['8', 'Cuboidal epithelium (ducts and acini)', 'Mixed salivary gland', 'Secretes saliva (ducts and acini)'],
        ['9', 'Pseudostratified ciliated columnar w/ goblet', 'Trachea', 'Traps and sweeps away dust'],
        ['10', 'Transitional epithelium (urothelium)', 'Urinary bladder', 'Stretches, urine barrier'],
        ['11', 'Serous acini with duct lining (cuboidal)', 'Serous salivary gland (parotid)', 'Watery enzyme-rich saliva'],
      ],
    },
  },
  {
    id: 'cartilage',
    tabLabel: 'Cartilage',
    title: 'Cartilage Histology Atlas',
    subtitle: 'Hyaline, Elastic & White Fibrocartilage • H&E sections & comparison',
    pdfUrl: '/slides/Cartilage_Histology_Atlas.pdf',
    downloadFilename: 'Cartilage_Histology_Atlas.pdf',
    pageCount: 4,
    stainSummary: 'H&E Stained • 40x High Power',
    accentColor: 'fuchsia',
    slides: [
      {
        id: 'cart-01',
        slideNumber: '01',
        title: 'Hyaline Cartilage',
        example: 'Tracheal ring',
        tissueType: 'Hyaline cartilage',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 1,
        brief: 'Glassy, homogeneous pink matrix with rounded chondrocytes in lacunae, often in groups.',
        commonSites: 'Tracheal rings, costal cartilages, nose, larynx, articular surfaces of synovial joints.',
        features: [
          'Rounded chondrocytes sit inside lacunae scattered through the matrix.',
          'Isogenous groups: small clusters of cells formed by division of a single cell.',
          'The matrix is smooth, pink, and glassy; type II collagen is present but fibres are invisible by light microscopy.',
          'A thin fibrous band along the edges is the perichondrium (absent at articular surfaces and epiphyseal plates).',
        ],
        functions: [
          'Smooth, low-friction surface for joint movement.',
          'Firm but slightly flexible support that keeps airways open.',
          'Template for bone growth at the epiphyseal plates.',
        ],
        howToSpotIt:
          'Look for numerous lacunae in a uniform, glassy-looking matrix. Cells in isogenous groups and a perichondrium at the edge confirm it. No visible fibres.',
        keyClues: ['glassy matrix', 'isogenous groups', 'perichondrium present', 'no visible fibres'],
        examTip: 'If the matrix looks clean and featureless between the cells, think hyaline first.',
      },
      {
        id: 'cart-02',
        slideNumber: '02',
        title: 'Elastic Cartilage',
        example: 'Pinna of the ear / epiglottis',
        tissueType: 'Elastic cartilage',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 2,
        brief: 'Chondrocytes in lacunae within a flexible matrix packed with elastic fibres.',
        commonSites: 'Pinna of the ear, epiglottis, and auditory (Eustachian) tube.',
        features: [
          'Numerous chondrocytes occupy lacunae and may appear in small groups.',
          'The matrix contains abundant branching elastic fibres in addition to type II collagen.',
          'A perichondrium is present around the cartilage.',
          'Cells are more crowded and the matrix less glassy than in hyaline cartilage.',
        ],
        functions: [
          'Provides flexible support.',
          'Lets the structure spring back to its original shape after bending.',
        ],
        howToSpotIt:
          'Find lacunae set in a flexible matrix that is rich in elastic fibres. The matrix looks more fibrous / stringy than glassy, and the perichondrium is present.',
        keyClues: ['branching elastic fibres', 'crowded chondrocytes', 'perichondrium present', 'stringy matrix'],
        examTip:
          'In plain H&E, elastic fibres blend into the pink matrix; special stains (orcein, Verhoeff) show them dark.',
      },
      {
        id: 'cart-03',
        slideNumber: '03',
        title: 'White Fibrocartilage',
        example: 'Intervertebral disc (annulus fibrosus)',
        tissueType: 'White fibrocartilage',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 3,
        brief: 'Thick collagen bundles with chondrocytes in lacunae, commonly arranged in rows.',
        commonSites: 'Intervertebral discs (annulus fibrosus), pubic symphysis, and menisci of the knee.',
        features: [
          'Chondrocytes lie in lacunae, often arranged in rows between collagen bundles.',
          'The matrix is dominated by thick, wavy bundles of type I collagen.',
          'There is less ground substance than in hyaline cartilage.',
          'The perichondrium is absent.',
        ],
        functions: [
          'Resists compression and tensile forces.',
          'Provides strong, shock-absorbing support.',
        ],
        howToSpotIt:
          'Look for thick, wavy collagen bundles with chondrocytes in rows squeezed between them. Few cells overall and no perichondrium.',
        keyClues: ['thick type I collagen bundles', 'chondrocytes in rows', 'no perichondrium'],
        examTip:
          'It looks like dense connective tissue, but the cells sit in small lacunae — that is the clue it is cartilage.',
      },
    ],
    comparison: {
      title: 'Quick Comparison — Three Types of Cartilage',
      subtitle: 'PDF Page 4',
      headers: ['Feature', 'Hyaline', 'Elastic', 'White Fibro'],
      rows: [
        ['Matrix', 'Glassy, homogeneous', 'Elastic fibres', 'Thick type I collagen bundles'],
        ['Cells', 'Rounded, in lacunae, isogenous groups', 'Numerous, in lacunae, small groups', 'Rows between bundles'],
        ['Perichondrium', 'Present (not at joints / epiphyseal plates)', 'Present', 'Absent'],
        ['Function', 'Smooth, firm support', 'Flexible, springs back', 'Resists compression & tension'],
        ['Sites', 'Trachea, costal cartilage, nose, larynx, joint surfaces', 'Ear pinna, epiglottis, Eustachian tube', 'IV disc, pubic symphysis, knee menisci'],
      ],
      summaryTip:
        'Check the matrix first, then the arrangement of cells. Glassy = hyaline. Elastic fibres = elastic. Thick collagen + rows of cells = fibrocartilage.',
    },
  },
  {
    id: 'bone',
    tabLabel: 'Bone',
    title: 'Compact Bone Histology',
    subtitle: 'Ground bone sections • TS & LS at 10x and 40x with comparison table',
    pdfUrl: '/slides/Compact_Bone_Histology%20(1).pdf',
    downloadFilename: 'Compact_Bone_Histology (1).pdf',
    pageCount: 5,
    stainSummary: 'Ground Bone • 10x & 40x',
    accentColor: 'amber',
    slides: [
      {
        id: 'bone-01',
        slideNumber: '01',
        title: 'Compact Bone — Transverse Section (TS), 10x',
        example: 'Transverse section (TS), 10x',
        tissueType: 'Dense lamellar bone',
        stainAndMag: 'Ground Bone • 10x Low Power',
        pageNumber: 1,
        brief: 'Solid bone built from tightly packed osteons. Cut across, each osteon looks like a round target.',
        features: [
          'Many round osteons (Haversian systems), each with a dark Haversian canal in the centre.',
          'Fine concentric rings around each canal are the lamellae.',
          'Irregular fragments between osteons are interstitial lamellae.',
          "Oblique channels joining the canals are Volkmann's canals.",
        ],
        functions: [
          'Strong support and protection for the body and organs.',
          'Canals carry blood vessels and nerves deep into the bone.',
          'Stores calcium and phosphate.',
        ],
        howToSpotIt:
          'Hunt for round "targets": a dark hole with rings around it. Many targets packed side by side, with odd-shaped patches in the gaps, means transverse compact bone.',
        keyClues: ['round osteons', 'dark central canal', 'concentric rings', 'patches between'],
      },
      {
        id: 'bone-02',
        slideNumber: '02',
        title: 'Compact Bone — Longitudinal Section (LS), 10x',
        example: 'Longitudinal section (LS), 10x',
        tissueType: 'Dense lamellar bone',
        stainAndMag: 'Ground Bone • 10x Low Power',
        pageNumber: 2,
        brief: 'The same bone cut along its length. Osteons now appear as long parallel stripes instead of circles.',
        features: [
          'Long, straight Haversian canals running side by side.',
          'Lamellae run parallel to the canals, giving a striped look.',
          'Small dark dots in lines are lacunae, placed in rows between lamellae.',
          'Brown dark debris in the canals is typical of ground (dried) bone.',
        ],
        functions: [
          'Lengthwise canals form a path for blood supply and nerves.',
          'Parallel lamellae give resistance to bending and twisting.',
          'Strong shaft for muscle attachment and movement.',
        ],
        howToSpotIt:
          'No circles here! Look for long parallel stripes with dotted rows running along them. Dark streaks inside a stripe are the Haversian canals.',
        keyClues: ['parallel stripes', 'long canals', 'rows of lacunae', 'no round rings'],
      },
      {
        id: 'bone-03',
        slideNumber: '03',
        title: 'Compact Bone — TS Osteon with Lacunae, 40x',
        example: 'Transverse section (TS), 40x',
        tissueType: 'Osteon with lacunae',
        stainAndMag: 'Ground Bone • 40x High Power',
        pageNumber: 3,
        brief: 'High power shows the rings of one osteon clearly, with tiny lacunae marked by the arrows.',
        features: [
          'Arrows point to lacunae, small spaces that housed osteocytes.',
          'Clear concentric lamellae circle each Haversian canal.',
          'Lacunae lie between the lamellae, following the ring pattern.',
          'Hair-like canaliculi connect neighbouring lacunae.',
        ],
        functions: [
          'Osteocytes in lacunae maintain the bone matrix.',
          'Canaliculi pass nutrients and signals between cells.',
          'Osteocytes sense mechanical stress on the bone.',
        ],
        howToSpotIt:
          'Follow an arrow: tiny dark dots sitting on a ring line are lacunae. Then count the rings outward from the dark canal in the centre.',
        keyClues: ['dots on ring lines', 'arrows = lacunae', 'layered rings', 'dark central canal'],
      },
      {
        id: 'bone-04',
        slideNumber: '04',
        title: 'Compact Bone — LS Parallel Lamellae, 40x',
        example: 'Longitudinal section (LS), 40x',
        tissueType: 'Parallel lamellae',
        stainAndMag: 'Ground Bone • 40x High Power',
        pageNumber: 4,
        brief: 'At high power the longitudinal view shows closely packed fine lines, all running the same way.',
        features: [
          'Tightly packed parallel lamellae seen as fine lines.',
          'A Haversian canal runs lengthwise with dark material inside.',
          'Faint lacunae follow the lamellar lines in rows.',
          'Edges of the canal are lined by the innermost lamella.',
        ],
        functions: [
          'Parallel layers add strength along the bone axis.',
          'The canal feeds the cells in the surrounding lamellae.',
          'Layered structure resists cracks spreading.',
        ],
        howToSpotIt:
          'Look for fine straight lines all running in one direction, with a darker lengthwise canal in between. If you see circles, it is the TS slide.',
        keyClues: ['fine parallel lines', 'lengthwise canal', 'one direction', 'no circles'],
      },
    ],
    comparison: {
      title: 'TS vs LS at a Glance — Compact Bone',
      subtitle: 'PDF Page 5',
      headers: ['Feature', 'Transverse (TS)', 'Longitudinal (LS)'],
      rows: [
        ['Osteon', 'Round target with rings', 'Long parallel stripes'],
        ['Haversian canal', 'Round / oval hole', 'Long lengthwise channel'],
        ['Lamellae', 'Concentric circles', 'Straight parallel lines'],
        ['Lacunae', 'Dots arranged in rings', 'Dots arranged in rows'],
        ["Volkmann's canal", 'Oblique link between canals', 'Crosses between canals'],
      ],
      summaryTip:
        'Remember: in ground bone the cells are gone, so only the empty lacunae, canaliculi, and canals are visible. Circles = TS, stripes = LS.',
    },
  },
  {
    id: 'muscles',
    tabLabel: 'Muscles',
    title: 'Muscular Tissue Histology',
    subtitle: 'Skeletal, Cardiac & Smooth Muscle • 10x overview & 40x high-power views',
    pdfUrl: '/slides/Muscular_Tissue_Histology.pdf',
    downloadFilename: 'Muscular_Tissue_Histology.pdf',
    pageCount: 5,
    stainSummary: 'H&E Stained • 10x & 40x',
    accentColor: 'rose',
    slides: [
      {
        id: 'mus-01',
        slideNumber: '01',
        title: 'Muscular Tissue — Low-Power Overview',
        example: 'Skeletal vs Cardiac vs Smooth, 10x',
        tissueType: 'Comparative low-power panel',
        stainAndMag: 'H&E • 10x Low Power',
        pageNumber: 1,
        brief: 'Side-by-side low-power pattern comparison of skeletal, cardiac, and smooth muscle.',
        features: [
          'Skeletal: broad, straight, parallel bundles with clear pale gaps between them.',
          'Cardiac: shorter bundles that criss-cross and branch into a net-like pattern.',
          'Smooth: a uniform pink sheet with no obvious bundles or gaps.',
        ],
        functions: [
          'Skeletal muscle moves the skeleton; cardiac muscle pumps blood; smooth muscle squeezes hollow organs and vessels.',
        ],
        howToSpotIt:
          'At low power ask "what is the pattern?" Straight parallel bands = skeletal, branching net = cardiac, plain even sheet = smooth.',
        keyClues: ['parallel bands', 'branching net', 'even pink sheet'],
      },
      {
        id: 'mus-02',
        slideNumber: '02',
        title: 'Skeletal Muscle',
        example: 'Longitudinal section, 40x',
        tissueType: 'Striated, voluntary muscle',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 2,
        brief: 'Long, straight fibres lying parallel, each crossed by fine light and dark stripes.',
        features: [
          'Long, cylindrical, unbranched fibres running parallel to each other.',
          'Regular cross-striations (alternating light and dark bands) along the fibres.',
          'Multinucleated cells: flat nuclei pushed to the periphery, just under the cell membrane.',
          'Pale gaps between bundles are connective tissue spaces.',
        ],
        functions: [
          'Voluntary movement by pulling on bones.',
          'Maintains posture and joint stability.',
          'Produces body heat when it contracts.',
        ],
        howToSpotIt:
          'Think "long, straight and striped". Find a broad pink band, look for faint cross-lines, then check the edge of the fibre for flat purple nuclei hugging the membrane.',
        keyClues: ['unbranched', 'cross-striations', 'many nuclei', 'nuclei at the edge'],
      },
      {
        id: 'mus-03',
        slideNumber: '03',
        title: 'Cardiac Muscle',
        example: 'Longitudinal section, 40x',
        tissueType: 'Striated, involuntary muscle',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 3,
        brief: 'Shorter cells that branch and join their neighbours into a network, each with one central nucleus.',
        features: [
          'Shorter cylindrical cells that branch and interconnect (anastomosing network).',
          'Striations are present but fainter than in skeletal muscle.',
          'Usually one (sometimes two) oval, central nucleus per cell.',
          'Dark transverse lines between cells are intercalated discs (when visible).',
        ],
        functions: [
          'Pumps blood by rhythmic contraction of the heart wall.',
          'Contracts without conscious control.',
          'Intercalated discs let the cells contract together.',
        ],
        howToSpotIt:
          'Look for fibres that split and rejoin like a net, with one oval nucleus in the middle of each cell. Faint stripes plus branching means cardiac.',
        keyClues: ['branching fibres', 'one central nucleus', 'faint striations', 'intercalated discs'],
      },
      {
        id: 'mus-04',
        slideNumber: '04',
        title: 'Smooth Muscle',
        example: 'Sheets of spindle cells, 40x',
        tissueType: 'Non-striated, involuntary muscle',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 4,
        brief: 'Tapered, spindle-shaped cells packed into tight overlapping sheets, with no cross-stripes.',
        features: [
          'Tapered spindle-shaped cells arranged in tight, overlapping sheets.',
          'No striations: the cytoplasm looks smooth and evenly pink.',
          'Single, elongated, cigar-shaped central nucleus in each cell (marked by arrows).',
          'Many purple dots scattered through a pink sheet are the nuclei.',
        ],
        functions: [
          'Moves food, urine, and other contents along hollow organs.',
          'Controls blood vessel diameter and blood pressure.',
          'Slow, sustained, involuntary contraction.',
        ],
        howToSpotIt:
          'Follow the arrows to the cigar-shaped nuclei in the middle of the cells. A smooth pink sheet with no stripes and many scattered purple dots is smooth muscle.',
        keyClues: ['no striations', 'spindle cells', 'cigar-shaped nucleus', 'central nucleus'],
      },
    ],
    comparison: {
      title: 'Skeletal vs Cardiac vs Smooth Muscle',
      subtitle: 'PDF Page 5',
      headers: ['Feature', 'Skeletal', 'Cardiac', 'Smooth'],
      rows: [
        ['Cell shape', 'Long, cylindrical, unbranched', 'Short, cylindrical, branched', 'Spindle-shaped (fusiform)'],
        ['Striations', 'Prominent cross-striations', 'Present (less distinct)', 'Absent (non-striated)'],
        ['Nuclei', 'Multiple, peripheral', 'Single (or two), central', 'Single, elongated, central'],
        ['Control', 'Voluntary', 'Involuntary', 'Involuntary'],
        ['Location', 'Attached to bones', 'Wall of the heart (myocardium)', 'Walls of hollow organs & vessels'],
      ],
      summaryTip:
        'Stripes? No = smooth. Yes + branching with central nucleus = cardiac. Yes + unbranched with edge nuclei = skeletal.',
    },
  },
  {
    id: 'lymph',
    tabLabel: 'Lymph',
    title: 'Lymphatic Tissue Atlas',
    subtitle: 'Thymus, Lymph Node, Spleen & Palatine Tonsil • H&E spotting guide',
    pdfUrl: '/slides/Lymphatic_Tissue_Histology_Atlas.pdf',
    downloadFilename: 'Lymphatic_Tissue_Histology_Atlas.pdf',
    pageCount: 5,
    stainSummary: 'H&E Stained • 40x High Power',
    accentColor: 'teal',
    slides: [
      {
        id: 'lym-01',
        slideNumber: '01',
        title: 'Thymus',
        example: 'Primary lymphoid organ (T-cell maturation)',
        tissueType: 'Thymus',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 1,
        brief: "Lobulated primary lymphoid organ where T-lymphocytes (thymocytes) mature.",
        commonSites: "Cortex (dense, dark) and medulla (pale) of each lobule, with Hassall's corpuscles in the medulla.",
        features: [
          'A capsule sends fibrous septa that divide the tissue into lobules.',
          'Each lobule has an outer cortex of densely packed lymphocytes and an inner medulla with loosely arranged lymphocytes and blood vessels.',
          'Macrophages and epithelioid cells are present; epithelioid cells form the cytoreticulum and the blood-thymic barrier.',
          "Degenerating epitheliocytes form concentric (rosette) pink masses: Hassall's corpuscles.",
        ],
        functions: [
          'Site where T-lymphocytes (thymocytes) differentiate.',
          'Blood-thymic barrier protects developing T-cells from circulating antigens.',
        ],
        howToSpotIt:
          "Find the Hassall's corpuscle: a concentric, pink (eosinophilic) rosette in a pale, loosely packed medulla. Lobules with a dark cortex confirm it. No follicles.",
        keyClues: ["Hassall's corpuscle", 'pink rosette', 'lobules w/ dark cortex', 'no follicles'],
        examTip: "Hassall's corpuscles are found only in the thymus, so spotting one settles the answer.",
      },
      {
        id: 'lym-02',
        slideNumber: '02',
        title: 'Lymph Node',
        example: 'Cortex and lymphoid follicle',
        tissueType: 'Lymph node',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 2,
        brief: 'Encapsulated secondary lymphoid organ that filters lymph and houses B- and T-cell zones.',
        commonSites: 'Cortex (follicles), paracortex (T-cells), and medulla (cords and sinuses) along lymph vessels.',
        features: [
          'A fibrous capsule and subcapsular sinus are present.',
          'The outer cortex contains lymphoid follicles; the inner medulla contains medullary cords and sinuses.',
          'Each follicle has a pale germinal centre (active B-cells) and a dark peripheral rim (inactive B-cells).',
          'In the medulla, macrophages and plasma cells form branching cords along the medullary sinuses.',
          'The paracortex contains T-lymphocytes.',
        ],
        functions: [
          'Filters lymph; lymph flows from the subcapsular sinus to the medullary sinus.',
          'Site of B-cell activation (follicles) and T-cell zone (paracortex).',
        ],
        howToSpotIt:
          'Look for a round follicle with a pale centre (germinal centre) and a dark rim in the cortex, under a capsule with a subcapsular sinus. Deeper, medullary cords separate pale sinuses.',
        keyClues: ['subcapsular sinus', 'pale germinal centre', 'dark rim', 'medullary cords'],
        examTip: 'Follicle + capsule + sinuses = lymph node. A tonsil has follicles too, but with an epithelium.',
      },
      {
        id: 'lym-03',
        slideNumber: '03',
        title: 'Spleen',
        example: 'White pulp with eccentric central artery',
        tissueType: 'Spleen',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 3,
        brief: 'Largest lymphoid organ; filters blood with red pulp and white pulp.',
        commonSites: 'White pulp (follicles around the central artery) within red pulp (splenic cords and sinusoids).',
        features: [
          'Both red pulp and white pulp are present.',
          'A thick capsule sends septa into the parenchyma.',
          'Red pulp forms the major part: RBCs, lymphocytes, and macrophages in branching splenic cords (cords of Billroth) beside sinusoids.',
          'White pulp is lymphocytes in follicles with a pale germinal centre and a dark rim.',
          'B-cells surround an eccentric central artery (splenic nodule / Malpighian corpuscle).',
        ],
        functions: [
          'Filters blood and removes old red blood cells.',
          'Immune responses to blood-borne antigens (white pulp).',
        ],
        howToSpotIt:
          'Look for a central artery pushed off-centre inside a round white pulp nodule, surrounded by the large, reddish red pulp with cords of Billroth.',
        keyClues: ['eccentric central artery', 'Malpighian corpuscle', 'red pulp', 'cords of Billroth'],
        examTip: 'Eccentric artery = Malpighian corpuscle = spleen. The artery is the giveaway in a follicle.',
      },
      {
        id: 'lym-04',
        slideNumber: '04',
        title: 'Palatine Tonsil',
        example: 'Epithelium with lymphoid follicle (MALT)',
        tissueType: 'Palatine tonsil',
        stainAndMag: 'H&E • 40x High Power',
        pageNumber: 4,
        brief: 'Mucosa-associated lymphoid tissue (MALT) beneath a stratified squamous epithelium with crypts.',
        commonSites: 'Lateral wall of the oropharynx, between the palatoglossal and palatopharyngeal arches.',
        features: [
          'Stratified squamous non-keratinized epithelium covers the surface.',
          'The epithelium invaginates to form deep crypts.',
          'Along the epithelium, B-cells aggregate into follicles with a pale germinal centre and a dark peripheral rim.',
          'T-lymphocytes lie outside the follicles.',
        ],
        functions: [
          'Mucosal defence: samples antigens entering the mouth and throat.',
          'Produces lymphocytes and antibodies at the mucosal surface.',
        ],
        howToSpotIt:
          'Look for stratified squamous non-keratinized epithelium on top, dipping into a crypt, with lymphoid follicles right beneath it. No capsule sinuses as in a node.',
        keyClues: ['stratified squamous non-keratinized', 'deep crypts', 'follicles beneath epithelium'],
        examTip: 'Lymphoid follicles directly under an epithelium means MALT: tonsil.',
      },
    ],
    comparison: {
      title: 'Quick Comparison — Lymphatic Organs',
      subtitle: 'PDF Page 5',
      headers: ['Organ', 'Key Distinguishing Feature', 'Architecture', 'Dominant Lymphocytes'],
      rows: [
        [
          'Thymus',
          "Hassall's corpuscles (concentric pink masses)",
          'Lobules, septa; outer cortex & inner medulla',
          'T-cells (thymocytes) maturing in cortex and medulla',
        ],
        [
          'Lymph node',
          'Subcapsular sinus & medullary cords/sinuses',
          'Capsule, outer cortex, paracortex, inner medulla',
          'B-cells in follicles & cords; T-cells in paracortex',
        ],
        [
          'Spleen',
          'Eccentric central artery (Malpighian corpuscle)',
          'Thick capsule & septa; red pulp & white pulp',
          'B-cells in white pulp follicles around artery',
        ],
        [
          'Palatine tonsil',
          'Stratified squamous epithelium with crypts',
          'MALT with deep crypts',
          'B-cells in follicles along epithelium; T-cells outside',
        ],
      ],
      summaryTip:
        "Ask: Hassall's corpuscle (thymus), subcapsular sinus (node), eccentric central artery (spleen), or epithelium with crypts (tonsil)?",
    },
  },
];
