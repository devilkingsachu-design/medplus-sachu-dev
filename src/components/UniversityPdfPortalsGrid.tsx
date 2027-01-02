import { ExternalLink, FileText } from 'lucide-react';
import { UNIVERSITY_PDF_PORTALS } from '../data/universityPdfPortals';

interface UniversityPdfPortalsGridProps {
  heading?: string;
  subheading?: string;
  className?: string;
}

const TAG_STYLES: Record<string, string> = {
  Official: 'bg-teal-50 text-teal-800 border-teal-200',
  '1st Year': 'bg-sky-50 text-sky-800 border-sky-200',
  'Drive PDFs': 'bg-amber-50 text-amber-800 border-amber-200',
  'Free PDFs': 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export function UniversityPdfPortalsGrid({
  heading = 'Official University Question Papers (PDFs)',
  subheading = 'Direct 1-tap access to verified university archives and downloadable MBBS PDFs',
  className = '',
}: UniversityPdfPortalsGridProps) {
  return (
    <section
      aria-label={heading}
      className={`bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display tracking-tight leading-snug">
              <span aria-hidden="true" className="mr-1.5">
                📄
              </span>
              {heading}
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5 leading-relaxed">
              {subheading}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {UNIVERSITY_PDF_PORTALS.map((portal) => {
          const badgeStyle =
            TAG_STYLES[portal.tag] || 'bg-teal-50 text-teal-800 border-teal-200';
          return (
            <a
              key={portal.id}
              href={portal.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col justify-between gap-3 p-4 rounded-xl bg-slate-50 hover:bg-teal-50/50 border border-slate-200 hover:border-teal-300 transition-colors min-h-[104px] focus-visible:outline-2 focus-visible:outline-teal-700"
            >
              <div className="flex items-start justify-between gap-2.5">
                <span className="text-sm font-semibold text-slate-900 group-hover:text-teal-900 leading-snug">
                  {portal.title}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 ${badgeStyle}`}
                >
                  <span>{portal.tag}</span>
                  <ExternalLink className="w-3 h-3" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span className="line-clamp-1">{portal.subtitle}</span>
                <span className="font-semibold text-teal-700 group-hover:text-teal-800 whitespace-nowrap shrink-0">
                  Open PDF →
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
