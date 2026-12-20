import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Plus } from 'lucide-react';
import BackToHome from '../components/BackToHome';
import { useProviderContext } from '../components/ProviderLayout';
import { rememberActiveServices } from '../hooks/useActiveServices';
import { ServiceVerification } from '../types';
import { ALL_SERVICES_CATALOG, REQUEST_SERVICES, ServiceItem } from '../data/serviceCatalog';
import { getProviderVerifications, subscribeProviderVerifications } from '../lib/verificationService';
import ServiceActivationModal from '../components/ServiceActivationModal';

/** Services this provider offers first, then ones in review, then the rest. */
const RANK: Record<string, number> = { verified: 0, pending: 1 };

export default function ProviderMyServices() {
  const { user, categories } = useProviderContext();
  const [verifications, setVerifications] = useState<Record<string, ServiceVerification>>({});
  const [activeServiceForModal, setActiveServiceForModal] = useState<ServiceItem | null>(null);

  // Load and subscribe to verifications
  const loadVerifications = async () => {
    if (!user.uid) return;
    const data = await getProviderVerifications(user.uid);
    setVerifications(data);
  };

  useEffect(() => {
    loadVerifications();
  }, [user.uid]);

  // Follow review results live (an admin approves or rejects on the admin site)
  useEffect(() => {
    if (!user.uid) return;
    return subscribeProviderVerifications(user.uid, setVerifications);
  }, [user.uid]);

  // Home's background photos follow the approved services.
  useEffect(() => {
    if (Object.keys(verifications).length > 0) rememberActiveServices(user.uid, categories, verifications);
  }, [user.uid, categories.join('|'), verifications]);

  // Current services, plus any retired service this provider already applied for.
  const shownServices = [
    ...REQUEST_SERVICES,
    ...ALL_SERVICES_CATALOG.filter((s) => !REQUEST_SERVICES.includes(s) && verifications[s.id]),
  ].sort((a, b) => (RANK[verifications[a.id]?.status] ?? 2) - (RANK[verifications[b.id]?.status] ?? 2));

  return (
    <div className="max-w-5xl mx-auto px-5 pt-6 pb-8">
      <BackToHome />
      <h1 className="md:mt-3 text-[28px] font-medium tracking-tight leading-tight">My Services</h1>
      <p className="mt-1 text-sm text-rich-black/65">Activate a service to get its requests. You'll upload documents for our team to check.</p>

      <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
        {shownServices.map((service) => {
          const Icon = service.IconComponent;
          const status = verifications[service.id]?.status;
          return (
            <button
              key={service.id}
              type="button"
              onClick={() => setActiveServiceForModal(service)}
              className="bg-white border border-warm-gray hover:border-accent-gold rounded-2xl p-4 text-left flex flex-col gap-3 transition-all hover:shadow-md cursor-pointer"
            >
              <span className="w-full flex items-start justify-between gap-1">
                <Icon size={44} className="shrink-0" />
                {status === 'verified' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full whitespace-nowrap"><CheckCircle2 size={12} /> Active</span>
                ) : status === 'pending' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full whitespace-nowrap"><Clock size={12} /> In review</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7d6744] bg-[#f3ede3] px-2.5 py-1 rounded-full whitespace-nowrap"><Plus size={12} /> Activate</span>
                )}
              </span>
              <span className="text-[15px] font-medium leading-snug">{service.name}</span>
            </button>
          );
        })}
      </div>

      {/* Service Activation & Document Upload Modal */}
      {activeServiceForModal && (
        <ServiceActivationModal
          isOpen={Boolean(activeServiceForModal)}
          onClose={() => setActiveServiceForModal(null)}
          service={activeServiceForModal}
          currentVerification={verifications[activeServiceForModal.id]}
          allVerifications={verifications}
          user={user}
          onVerificationSaved={() => {
            loadVerifications();
          }}
        />
      )}
    </div>
  );
}
