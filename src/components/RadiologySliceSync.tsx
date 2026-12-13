import React, { useMemo } from 'react';
import { CrossSectionPlane } from '../types/medical';

interface RadiologySliceSyncProps {
  plane: CrossSectionPlane;
  sliceNormalized: number; // -1 to 1
  selectedStructureName?: string;
}

export const RadiologySliceSync: React.FC<RadiologySliceSyncProps> = ({
  plane,
  sliceNormalized,
  selectedStructureName,
}) => {
  const activePlane = plane === 'none' ? 'axial' : plane;

  const sliceInfo = useMemo(() => {
    if (activePlane === 'axial') {
      if (sliceNormalized > 0.45) {
        return {
          title: 'Axial T1/CT Head · Basal Ganglia Level',
          levelTag: 'Cranial Vault (Supra-tentorial)',
          modality: 'NCCT / T1 MRI Head',
          landmarks: ['Falx cerebri & frontal horns', 'Thalamus & internal capsule', 'Superior sagittal sinus'],
          variant: 'head-axial' as const,
        };
      }
      if (sliceNormalized > -0.05) {
        return {
          title: 'Axial CT Thorax · Carina / T4–T5 Plane',
          levelTag: 'Mediastinal Window (T4/T5)',
          modality: 'CECT Thorax',
          landmarks: ['Ascending & descending aorta', 'Pulmonary trunk & SVC', 'Right/Left lung parenchyma'],
          variant: 'thorax-axial' as const,
        };
      }
      if (sliceNormalized > -0.45) {
        return {
          title: 'Axial CT Abdomen · L1 Transpyloric Plane',
          levelTag: 'Upper Abdomen (L1)',
          modality: 'CECT Abdomen (Portal Phase)',
          landmarks: ['Hepatic segments & portal vein', 'Stomach, spleen & pancreas', 'Bilateral renal hila & aorta'],
          variant: 'abdomen-axial' as const,
        };
      }
      return {
        title: 'Axial CT Pelvis · Acetabular / Pelvic Ring',
        levelTag: 'True Pelvis (S2–Pubis)',
        modality: 'CT Pelvis',
        landmarks: ['Urinary bladder & iliac wings', 'Femoral heads in acetabula', 'Rectosigmoid & iliac vessels'],
        variant: 'pelvis-axial' as const,
      };
    }

    if (activePlane === 'sagittal') {
      return {
        title: 'Midline Sagittal T1 MRI · Craniospinal & Visceral',
        levelTag: `Sagittal Offset ${(sliceNormalized * 18).toFixed(0)} mm`,
        modality: 'T1-Weighted Sagittal MRI',
        landmarks: ['Corpus callosum & 4th ventricle', 'Sternum, heart & diaphragm dome', 'Vertebral bodies C1–S1 & spinal canal'],
        variant: 'sagittal' as const,
      };
    }

    return {
      title: 'Coronal CT Reconstruction · Thoracoabdominal',
      levelTag: `Coronal Offset ${(sliceNormalized * 14).toFixed(0)} mm`,
      modality: 'Coronal MPR CT',
      landmarks: ['Tracheal bifurcation & lung apices', 'Cardiac silhouette & diaphragm', 'Liver, spleen & renal poles'],
      variant: 'coronal' as const,
    };
  }, [activePlane, sliceNormalized]);

  return (
    <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-mono text-cyan-400 truncate">{sliceInfo.modality}</p>
          <h4 className="text-sm font-semibold text-white truncate">{sliceInfo.title}</h4>
        </div>
        <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
          {sliceInfo.levelTag}
        </span>
      </div>

      <div className="relative bg-black aspect-[4/3] flex items-center justify-center p-3">
        <svg viewBox="0 0 320 240" className="w-full h-full">
          <rect width="320" height="240" fill="#030712" />
          {/* Calibration scale ticks */}
          <g stroke="#334155" strokeWidth="1">
            <line x1="296" y1="40" x2="296" y2="200" />
            {[40, 80, 120, 160, 200].map((y) => (
              <line key={y} x1="290" y1={y} x2="296" y2={y} />
            ))}
          </g>
          <text x="285" y="216" fill="#64748b" fontSize="8" fontFamily="IBM Plex Mono">
            10cm
          </text>

          {sliceInfo.variant === 'head-axial' && (
            <g>
              <ellipse cx="160" cy="120" rx="76" ry="92" fill="#1e293b" stroke="#e2e8f0" strokeWidth="7" />
              <ellipse cx="160" cy="120" rx="68" ry="83" fill="#475569" />
              <line x1="160" y1="38" x2="160" y2="202" stroke="#94a3b8" strokeWidth="1.5" />
              <path d="M148 92 Q156 108 144 126 M172 92 Q164 108 176 126" fill="none" stroke="#090d16" strokeWidth="7" strokeLinecap="round" />
              <ellipse cx="144" cy="126" rx="10" ry="18" fill="#64748b" />
              <ellipse cx="176" cy="126" rx="10" ry="18" fill="#64748b" />
              <text x="14" y="22" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono">A</text>
              <text x="14" y="228" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono">P</text>
            </g>
          )}

          {sliceInfo.variant === 'thorax-axial' && (
            <g>
              {/* Thoracic wall oval */}
              <ellipse cx="160" cy="124" rx="106" ry="74" fill="#0f172a" stroke="#cbd5e1" strokeWidth="4" />
              {/* Lung fields (air = dark) */}
              <ellipse cx="110" cy="122" rx="44" ry="54" fill="#020617" stroke="#334155" strokeWidth="1.5" />
              <ellipse cx="210" cy="122" rx="44" ry="54" fill="#020617" stroke="#334155" strokeWidth="1.5" />
              {/* Bronchovascular arborization */}
              <path d="M132 122 L95 104 M132 122 L92 138 M188 122 L225 104 M188 122 L228 138" stroke="#475569" strokeWidth="2" />
              {/* Vertebral body */}
              <rect x="144" y="164" width="32" height="24" rx="6" fill="#e2e8f0" />
              {/* Ascending Aorta, SVC, Descending Aorta */}
              <circle cx="152" cy="96" r="14" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="2" />
              <circle cx="132" cy="108" r="10" fill="#94a3b8" />
              <circle cx="172" cy="146" r="11" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="1.5" />
              <text x="14" y="24" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono">R · ANT</text>
              <text x="256" y="24" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono">L</text>
            </g>
          )}

          {sliceInfo.variant === 'abdomen-axial' && (
            <g>
              <ellipse cx="160" cy="124" rx="108" ry="76" fill="#1e293b" stroke="#94a3b8" strokeWidth="3" />
              {/* Liver left side of screen (patient right) */}
              <path d="M68 118 Q72 64 148 76 Q142 128 84 144 Z" fill="#64748b" stroke="#94a3b8" strokeWidth="1.5" />
              {/* Stomach & Spleen */}
              <ellipse cx="204" cy="96" rx="26" ry="18" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
              <ellipse cx="238" cy="134" rx="18" ry="26" fill="#64748b" />
              {/* Kidneys */}
              <ellipse cx="114" cy="154" rx="20" ry="14" fill="#94a3b8" />
              <ellipse cx="206" cy="152" rx="20" ry="14" fill="#94a3b8" />
              {/* Vertebra & Aorta/IVC */}
              <rect x="145" y="162" width="30" height="24" rx="5" fill="#e2e8f0" />
              <circle cx="164" cy="150" r="8" fill="#cbd5e1" />
              <circle cx="144" cy="148" r="8" fill="#94a3b8" />
            </g>
          )}

          {sliceInfo.variant === 'pelvis-axial' && (
            <g>
              <ellipse cx="160" cy="124" rx="106" ry="72" fill="#1e293b" stroke="#94a3b8" strokeWidth="3" />
              <ellipse cx="96" cy="128" rx="18" ry="26" fill="#e2e8f0" />
              <ellipse cx="224" cy="128" rx="18" ry="26" fill="#e2e8f0" />
              <ellipse cx="160" cy="94" rx="30" ry="20" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />
              <circle cx="160" cy="144" r="14" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              <rect x="142" y="168" width="36" height="16" rx="4" fill="#e2e8f0" />
            </g>
          )}

          {sliceInfo.variant === 'sagittal' && (
            <g>
              {/* Cranial + Spine + Torso Sagittal */}
              <ellipse cx="155" cy="54" rx="44" ry="38" fill="#334155" stroke="#cbd5e1" strokeWidth="3" />
              <path d="M132 52 Q156 32 178 52" fill="none" stroke="#e2e8f0" strokeWidth="5" />
              <ellipse cx="174" cy="68" rx="14" ry="12" fill="#64748b" />
              {/* Vertebral column */}
              {Array.from({ length: 11 }).map((_, idx) => (
                <rect key={idx} x={168} y={96 + idx * 12} width="14" height="9" rx="2" fill="#cbd5e1" />
              ))}
              {/* Heart & Diaphragm */}
              <ellipse cx="136" cy="134" rx="22" ry="26" fill="#475569" stroke="#94a3b8" strokeWidth="1.5" />
              <path d="M104 162 Q136 146 168 164" fill="none" stroke="#cbd5e1" strokeWidth="2.5" />
            </g>
          )}

          {sliceInfo.variant === 'coronal' && (
            <g>
              <path d="M106 38 Q160 22 214 38 L228 206 L92 206 Z" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
              <ellipse cx="122" cy="84" rx="26" ry="38" fill="#020617" stroke="#475569" strokeWidth="1.5" />
              <ellipse cx="198" cy="84" rx="26" ry="38" fill="#020617" stroke="#475569" strokeWidth="1.5" />
              <ellipse cx="164" cy="96" rx="22" ry="26" fill="#64748b" />
              <path d="M98 134 Q130 124 156 138 L152 172 L98 164 Z" fill="#475569" />
              <ellipse cx="198" cy="146" rx="16" ry="22" fill="#475569" />
              <line x1="160" y1="34" x2="160" y2="112" stroke="#cbd5e1" strokeWidth="4" />
            </g>
          )}
        </svg>

        {selectedStructureName && (
          <div className="absolute bottom-2.5 left-2.5 bg-slate-900/90 border border-slate-700 px-2.5 py-1 rounded text-[11px] font-mono text-cyan-300">
            Correlated: {selectedStructureName}
          </div>
        )}
      </div>

      <div className="px-3.5 py-2.5 border-t border-slate-800 space-y-1">
        <p className="text-[11px] font-mono text-slate-400">Key Radiological Landmarks</p>
        <ul className="text-xs text-slate-300 space-y-1">
          {sliceInfo.landmarks.map((lm, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="text-cyan-400 font-mono text-[11px]">0{i + 1}.</span>
              <span>{lm}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
