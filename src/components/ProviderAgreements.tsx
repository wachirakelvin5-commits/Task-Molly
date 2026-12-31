import React from 'react';
import { Download, FileText, ShieldCheck, Wallet, LockKeyhole } from 'lucide-react';
import { PROVIDER_AGREEMENTS, agreementUrl } from '../data/providerAgreements';

const ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  'standards-of-practice': ShieldCheck,
  'service-charge-and-fees': Wallet,
  'data-privacy-and-protection': LockKeyhole,
};

/** Agreements section on the Categories page: download-only, since providers accept them at sign-up. */
export default function ProviderAgreements() {
  return (
    <section aria-labelledby="provider-agreements-heading" className="pt-2">
      <div className="pb-3 border-b border-warm-gray/60">
        <h2 id="provider-agreements-heading" className="text-xl sm:text-2xl font-black text-rich-black tracking-tight">
          Agreements
        </h2>
        <p className="text-xs sm:text-sm text-rich-black/60 mt-1">
          You accepted these with our Terms when you signed up. Download them to read any time.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mt-4">
        {PROVIDER_AGREEMENTS.map((a) => {
          const Icon = ICONS[a.id] || FileText;
          const fileName = a.file.split('/').pop();
          return (
            <a
              key={a.id}
              href={agreementUrl(a, import.meta.env.BASE_URL)}
              download={fileName}
              target="_blank"
              rel="noopener"
              className="group relative p-4 rounded-3xl border-2 border-warm-gray bg-white hover:border-accent-gold shadow-2xs hover:shadow-md transition-all flex flex-col gap-3 min-h-[150px]"
            >
              <div className="flex items-center justify-between">
                <span className="w-11 h-11 rounded-2xl bg-accent-gold/10 text-accent-gold flex items-center justify-center">
                  <Icon size={22} />
                </span>
                <span className="text-[9px] uppercase tracking-wider font-extrabold text-rich-black/40">
                  {a.version}
                </span>
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-bold text-rich-black tracking-tight">{a.title}</h3>
                <p className="text-xs text-rich-black/60 mt-1 leading-snug">{a.summary}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 self-start text-[10px] font-black uppercase tracking-wider text-white bg-accent-gold group-hover:bg-accent-gold/85 px-3 py-1.5 rounded-full transition-colors">
                <Download size={12} /> Download PDF
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
