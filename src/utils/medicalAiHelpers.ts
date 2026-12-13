export const MEDICAL_AI_WELCOME =
  'Welcome to MedPlus Sachu Medical AI, developed by Admin. Powered by Google Cloud gemini 3.8 flash gemini 4 hydrogen and OpenAI architectures GPT 6.3 Astra, I provide clear, evidence-based explanations across all MBBS subjects. Please note that open internet browsing is disabled by the administrator—ask me anything related to medical science and clinical concepts.';

export const MEDICAL_AI_REFUSAL =
  'Access restricted: I am configured exclusively for medical education and clinical science. Please ask a question related to MBBS subjects or healthcare.';

export type MedicalAiModelMode = 'fast' | 'deep';

export interface MedicalAiSections {
  definition: string;
  keyConcepts: string[];
  clinicalCorrelation: string;
  examPoints: string[];
}

export interface MedicalAiApiResponse {
  isMedical: boolean;
  modelUsed: string;
  fallbackUsed: boolean;
  refusalMessage: string;
  sections: MedicalAiSections;
  spokenText: string;
  svgDiagram: string;
}

export interface MedicalChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isWelcome?: boolean;
  isRefusal?: boolean;
  isError?: boolean;
  modelUsed?: string;
  fallbackUsed?: boolean;
  sections?: MedicalAiSections;
  spokenText?: string;
  svgDiagram?: string;
}

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'style',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'marker',
  'clippath',
  'pattern',
  'g',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'title',
  'desc',
]);

const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'preserveaspectratio',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'transform',
  'text-anchor',
  'dominant-baseline',
  'alignment-baseline',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'class',
  'id',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'markerwidth',
  'markerheight',
  'refx',
  'refy',
  'orient',
  'markerunits',
  'marker-end',
  'marker-start',
  'marker-mid',
  'clip-path',
  'dx',
  'dy',
]);

const SVG_ATTR_TO_REACT: Record<string, string> = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
  'stroke-width': 'strokeWidth',
  'stroke-opacity': 'strokeOpacity',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'text-anchor': 'textAnchor',
  'dominant-baseline': 'dominantBaseline',
  'alignment-baseline': 'alignmentBaseline',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'font-style': 'fontStyle',
  'letter-spacing': 'letterSpacing',
  class: 'className',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  refx: 'refX',
  refy: 'refY',
  markerunits: 'markerUnits',
  'marker-end': 'markerEnd',
  'marker-start': 'markerStart',
  'marker-mid': 'markerMid',
  'clip-path': 'clipPath',
};

const TAG_CASE_MAP: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath',
};

export interface SanitizedSvgNode {
  tag: string;
  props: Record<string, string>;
  text?: string;
  children: SanitizedSvgNode[];
}

function sanitizeSvgStyleCss(rawCss: string): string {
  return rawCss
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/url\s*\([^)]*\)/gi, '')
    .replace(/<\/?style[^>]*>/gi, '')
    .trim();
}

function isSafeAttributeValue(attrName: string, value: string): boolean {
  const lower = value.toLowerCase();
  if (lower.includes('javascript:') || lower.includes('vbscript:') || lower.includes('expression(')) {
    return false;
  }
  if (lower.includes('data:text/html')) {
    return false;
  }
  if (attrName !== 'marker-end' && attrName !== 'marker-start' && attrName !== 'marker-mid' && attrName !== 'clip-path' && attrName !== 'fill' && attrName !== 'stroke') {
    if (lower.includes('url(')) return false;
  } else if (lower.includes('url(') && !/^url\(#[\w-]+\)$/i.test(value.trim())) {
    return false;
  }
  return true;
}

function buildSanitizedTree(el: Element, isRoot = false): SanitizedSvgNode | null {
  const rawTag = el.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(rawTag)) {
    return null;
  }

  const reactTag = TAG_CASE_MAP[rawTag] ?? rawTag;
  const props: Record<string, string> = {};

  for (const attr of Array.from(el.attributes)) {
    const attrLower = attr.name.toLowerCase();
    if (attrLower.startsWith('on')) continue;
    if (!ALLOWED_SVG_ATTRS.has(attrLower)) continue;
    if (!isSafeAttributeValue(attrLower, attr.value)) continue;

    const reactAttr = SVG_ATTR_TO_REACT[attrLower] ?? attr.name;
    if (reactTag === 'svg' && (reactAttr === 'width' || reactAttr === 'height')) {
      continue;
    }
    props[reactAttr] = attr.value;
  }

  if (isRoot) {
    props.xmlns = 'http://www.w3.org/2000/svg';
    if (!props.viewBox || !/^\s*-?\d+(\.\d+)?\s+-?\d+(\.\d+)?\s+\d+(\.\d+)?\s+\d+(\.\d+)?\s*$/.test(props.viewBox)) {
      props.viewBox = '0 0 600 360';
    }
    props.preserveAspectRatio = 'xMidYMid meet';
  }

  if (reactTag === 'style') {
    const cleanCss = sanitizeSvgStyleCss(el.textContent ?? '');
    if (!cleanCss) return null;
    return { tag: 'style', props, text: cleanCss, children: [] };
  }

  const children: SanitizedSvgNode[] = [];
  let textContent = '';

  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const childTree = buildSanitizedTree(node as Element, false);
      if (childTree) children.push(childTree);
    } else if (node.nodeType === Node.TEXT_NODE) {
      const val = node.textContent ?? '';
      if (val.trim()) {
        textContent += val;
      }
    }
  }

  return {
    tag: reactTag,
    props,
    text: textContent || undefined,
    children,
  };
}

export function parseSanitizedSvg(rawSvg: string): {
  tree: SanitizedSvgNode | null;
  serialized: string;
} {
  if (!rawSvg || typeof window === 'undefined') {
    return { tree: null, serialized: '' };
  }

  const startIdx = rawSvg.indexOf('<svg');
  const endIdx = rawSvg.lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1) {
    return { tree: null, serialized: '' };
  }

  const candidate = rawSvg.slice(startIdx, endIdx + 6);
  const parser = new DOMParser();
  const doc = parser.parseFromString(candidate, 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  const root = doc.documentElement;

  if (parseError || !root || root.tagName.toLowerCase() !== 'svg') {
    return { tree: null, serialized: '' };
  }

  const tree = buildSanitizedTree(root, true);
  if (!tree) {
    return { tree: null, serialized: '' };
  }

  const serializeNode = (n: SanitizedSvgNode): string => {
    const attrStr = Object.entries(n.props)
      .map(([k, v]) => {
        const xmlAttr =
          k === 'className'
            ? 'class'
            : k === 'viewBox' || k === 'preserveAspectRatio' || k === 'gradientUnits' || k === 'gradientTransform' || k === 'markerWidth' || k === 'markerHeight' || k === 'refX' || k === 'refY' || k === 'markerUnits'
              ? k
              : k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        const escaped = v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        return `${xmlAttr}="${escaped}"`;
      })
      .join(' ');
    const open = attrStr ? `<${n.tag} ${attrStr}>` : `<${n.tag}>`;
    const bodyText = n.text
      ? n.tag === 'style'
        ? n.text
        : n.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      : '';
    const inner = `${bodyText}${n.children.map(serializeNode).join('')}`;
    return `${open}${inner}</${n.tag}>`;
  };

  return { tree, serialized: serializeNode(tree) };
}

export function cleanTextForSpeech(input: string): string {
  return input
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*#`~_>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function stopMedicalSpeech(): void {
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser Web Speech errors on teardown
    }
  }
}

function splitSpeechChunks(text: string, maxLen = 210): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if ((current + ' ' + trimmed).trim().length <= maxLen) {
      current = (current + ' ' + trimmed).trim();
    } else {
      if (current) chunks.push(current);
      if (trimmed.length <= maxLen) {
        current = trimmed;
      } else {
        const words = trimmed.split(/\s+/);
        let sub = '';
        for (const word of words) {
          if ((sub + ' ' + word).trim().length <= maxLen) {
            sub = (sub + ' ' + word).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = word;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function speakMedicalText(
  rawText: string,
  options?: {
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): boolean {
  if (options?.muted || !isSpeechSynthesisSupported()) {
    options?.onEnd?.();
    return false;
  }

  const cleaned = cleanTextForSpeech(rawText);
  if (!cleaned) {
    options?.onEnd?.();
    return false;
  }

  stopMedicalSpeech();

  const chunks = splitSpeechChunks(cleaned);
  if (chunks.length === 0) {
    options?.onEnd?.();
    return false;
  }

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice =
    voices.find((v) => v.lang === 'en-IN') ??
    voices.find((v) => v.lang.startsWith('en-GB')) ??
    voices.find((v) => v.lang.startsWith('en-'));

  let started = false;
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }
    if (index === 0) {
      utterance.onstart = () => {
        if (!started) {
          started = true;
          options?.onStart?.();
        }
      };
    }
    if (index === chunks.length - 1) {
      utterance.onend = () => options?.onEnd?.();
      utterance.onerror = () => options?.onEnd?.();
    } else {
      utterance.onerror = () => options?.onEnd?.();
    }
    window.speechSynthesis.speak(utterance);
  });

  options?.onStart?.();
  return true;
}
