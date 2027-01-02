import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowLeft, Search, Send, ArrowRight, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebase';
import { buildRequestPayload, localIsoDate, submitServiceRequest, submitServiceRequests } from '../lib/requestForm';
import { requestToForm } from '../lib/editRequest';
import type { RequestContact } from '../lib/requestContact';
import HandoverPicker from './HandoverPicker';
import TimePicker from './TimePicker';
import type { Handover } from '../lib/tailoring';
import { toast } from 'sonner';
import { savePendingRequest, savePendingRequests } from '../lib/pendingRequestService';
import { BUILD_YOUR_OWN, CLIENT_CHOICES, REQUEST_SERVICES, ServiceItem, findService } from '../data/serviceCatalog';
import { MAX_SERVICES, missingDetails, servicesLabel, toggleService } from '../lib/buildRequest';
import { PickServices, ServiceDetails, ServiceTimes } from './BuildRequestSteps';
import LocationPicker, { LocationSelection } from './LocationPicker';
import { journeyFor } from '../data/serviceJourneys';
import {
  PREMIUM_MONTHS, PremiumMonths, Preferences, composeDescription, journeyFields, premiumLabel, togglePreference,
} from '../lib/requestJourney';

// One look for every box on the request form (same height; the description box is taller).
const BOX = 'w-full px-3.5 py-3 bg-primary-bg/50 border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold font-medium';

interface TaskRequestModalProps {
  onClose: () => void;
  initialService?: string;
  /** Pre-fills the first box. */
  initialDescription?: string;
  /** Premium request (a month +): adds the "How long" step. */
  premium?: boolean;
  /** 'modal' (default): a pop-up over the page. 'page': fills the page it's on (the Premium page). */
  layout?: 'modal' | 'page';
  /** Re-edit: an open request to change. The form opens filled in, on the details step. */
  editing?: {
    request: Record<string, any>;
    contact: RequestContact | null;
    /** The provider never turned up: saving reports that and posts the job again. */
    noShow?: boolean;
  };
}

// The request journey: choose a service → make it yours (tailored services) →
// how long (premium only) → your details. "Build Your Own Requests" instead picks several services
// and says what is needed for each.
type Step = 'selection' | 'pick' | 'details' | 'tailor' | 'duration' | 'client-info';
const STEP_LABELS: Record<Step, string> = {
  selection: 'Choose service',
  pick: 'Your services',
  details: 'What you need',
  tailor: 'Make it yours',
  duration: 'How long',
  'client-info': 'Your details',
};

function stepsFor(serviceId: string | undefined, premium: boolean): Step[] {
  const steps: Step[] = ['selection'];
  if (serviceId === BUILD_YOUR_OWN.id) steps.push('pick', 'details');
  if (journeyFor(serviceId)) steps.push('tailor');
  if (premium) steps.push('duration');
  steps.push('client-info');
  return steps;
}

function startLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return isNaN(date.getTime()) ? isoDate : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function TaskRequestModal({
  onClose, initialService, initialDescription = '', premium: premiumRequest = false, layout = 'modal', editing,
}: TaskRequestModalProps) {
  const navigate = useNavigate();

  const [saved] = useState(() => (editing ? requestToForm(editing.request, editing.contact, localIsoDate()) : null));
  const premium = premiumRequest || !!saved?.premiumMonths;

  // Find initial service if provided
  const initialMatch = saved ? saved.service : initialService === BUILD_YOUR_OWN.id ? BUILD_YOUR_OWN : initialService
    ? findService(initialService)
      || REQUEST_SERVICES.find(s => s.name.toLowerCase().includes(initialService.toLowerCase()))
      || null
    : null;

  const [step, setStep] = useState<Step>(() => (saved ? 'client-info' : initialMatch ? stepsFor(initialMatch.id, premium)[1] : 'selection'));
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(initialMatch);
  // "Make it yours" choices and notes; premium plan length.
  const [preferences, setPreferences] = useState<Preferences>(saved?.preferences ?? {});
  const [tailorNotes, setTailorNotes] = useState(saved?.notes ?? '');
  const [premiumMonths, setPremiumMonths] = useState<PremiumMonths>(saved?.premiumMonths ?? 3);
  const [customTaskTitle, setCustomTaskTitle] = useState(saved?.customTitle ?? '');
  const [searchQuery, setSearchQuery] = useState('');

  // Form Fields for Client Information (NO AMOUNT)
  const [clientName, setClientName] = useState(saved?.clientName ?? '');
  
  // Uber-like location autocomplete state
  const [locationData, setLocationData] = useState<LocationSelection>(saved?.location ?? {
    fullAddress: '',
    neighborhood: 'Kilimani',
    specificAddress: ''
  });
  const [unitOrApartment, setUnitOrApartment] = useState(saved?.unitOrApartment ?? '');

  const [taskDescription, setTaskDescription] = useState(saved?.description ?? initialDescription);

  // Scheduling (ASAP removed, schedule date kept)
  const [scheduledDate, setScheduledDate] = useState(() => saved?.scheduledDate ?? localIsoDate());
  const [time, setTime] = useState(editing?.noShow ? '' : saved?.time ?? '');
  // Tailoring only: how the garments get to and from the tailor.
  const [handover, setHandover] = useState<Handover>(saved?.handover ?? 'drop_off');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // "Build Your Own Requests": the services picked, what each needs, and any with its own time.
  const isBuild = selectedService?.id === BUILD_YOUR_OWN.id;
  const [picked, setPicked] = useState<ServiceItem[]>([]);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [times, setTimes] = useState<Record<string, string>>({});
  const togglePicked = (service: ServiceItem) => {
    const next = toggleService(picked, service);
    if (next === picked) toast.error(`You can add up to ${MAX_SERVICES} services at a time`);
    setPicked(next);
  };

  // Autofill client info if logged in
  useEffect(() => {
    const currentUser = auth.currentUser;
    if (currentUser) {
      if (currentUser.displayName && !saved?.clientName) setClientName(currentUser.displayName);
    }
  }, []);

  const descriptionPrompt = selectedService?.descriptionPrompt || 'Task description';
  const isNotepad = !!selectedService?.notepad;
  const journey = journeyFor(selectedService?.id);
  const steps = stepsFor(selectedService?.id, premium);
  const stepIndex = Math.max(0, steps.indexOf(step));
  const hasChoices = Object.keys(preferences).length > 0 || tailorNotes.trim().length > 0;
  // Tapped choices can stand in for a description, except where the list itself is the job.
  const descriptionOptional = hasChoices && !selectedService?.listRequired;
  const goNext = () => setStep(steps[Math.min(stepIndex + 1, steps.length - 1)]);
  const goBack = () => setStep(steps[Math.max(stepIndex - 1, 0)]);

  // An open request is one service, so it can't be changed into several.
  const filteredServices = (editing ? REQUEST_SERVICES : CLIENT_CHOICES).filter(service => {
    if (!searchQuery.trim()) return true;
    return service.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleSelectService = (service: ServiceItem) => {
    if (service.id !== selectedService?.id) {
      setPreferences({});
      setTailorNotes('');
    }
    setSelectedService(service);
    setStep(stepsFor(service.id, premium)[1]);
  };

  const handleBackToSelection = () => {
    setStep('selection');
  };

  const isPage = layout === 'page';
  // Once a request is sent, Back should skip the finished form: as a page it's replaced; the pop-up just closes.
  const leaveTo = (path: string) => {
    if (!isPage) onClose();
    navigate(path, { replace: isPage });
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) {
      toast.error('Please select a service');
      setStep('selection');
      return;
    }

    const missing = isBuild ? missingDetails(picked, details) : null;
    if (missing) {
      toast.error(missing);
      setStep(picked.length ? 'details' : 'pick');
      return;
    }

    if (!isBuild && !taskDescription.trim() && !descriptionOptional) {
      toast.error(isNotepad ? 'Please type your list' : selectedService.listRequired ? 'Please list your errands' : `Please fill in: ${descriptionPrompt}`);
      return;
    }

    if (!clientName.trim()) {
      toast.error('Please enter your name');
      return;
    }

    if (!locationData.fullAddress.trim() && !locationData.specificAddress.trim()) {
      toast.error('Please tap "Use my current location" to add where the job is');
      return;
    }

    if (!unitOrApartment.trim()) {
      toast.error('Please add your building or landmark and house number');
      return;
    }

    if (!time) {
      toast.error('Please choose a time');
      return;
    }

    setIsSubmitting(true);

    if (isBuild) {
      const payloads = picked.map((service) => ({
        ...buildRequestPayload({
          service,
          customTitle: '',
          clientName,
          clientPhone: auth.currentUser?.phoneNumber || undefined,
          location: locationData,
          unitOrApartment,
          description: composeDescription({
            serviceId: service.id,
            description: details[service.id],
            premiumMonths: premium ? premiumMonths : null,
            startLabel: premium ? startLabel(scheduledDate) : undefined,
          }),
          scheduledDate,
          scheduledTimeSlot: times[service.id] || time,
          handover,
        }),
        ...journeyFields(service.id, {}, premium ? premiumMonths : null),
      }));
      try {
        if (await submitServiceRequests(payloads, { location: locationData, unit: unitOrApartment }) === 'needs-login') {
          toast.success('Task details saved! Please log in to connect with matching verified pros.');
          leaveTo('/auth?redirect=pending-task');
          return;
        }
        toast.success(payloads.length === 1 ? 'Your request is posted! Matching pros will see it shortly.' : `Your ${payloads.length} requests are posted! Matching pros will see them shortly.`);
      } catch (error) {
        // Kept in the browser; the Tasks page retries posting them.
        console.error('Error creating requests:', error);
        savePendingRequests(payloads);
        toast.error("We couldn't post your requests just now. We'll retry from your Tasks page.");
      }
      leaveTo('/tasks');
      return;
    }

    const requestPayload = {
      ...buildRequestPayload({
        service: selectedService,
        customTitle: customTaskTitle,
        clientName,
        clientPhone: auth.currentUser?.phoneNumber || saved?.clientPhone,
        location: locationData,
        unitOrApartment,
        description: composeDescription({
          serviceId: selectedService.id,
          description: taskDescription,
          preferences,
          notes: tailorNotes,
          premiumMonths: premium ? premiumMonths : null,
          startLabel: premium ? startLabel(scheduledDate) : undefined,
        }),
        scheduledDate,
        scheduledTimeSlot: time,
        handover,
      }),
      ...journeyFields(selectedService.id, preferences, premium ? premiumMonths : null),
      // Re-edit keeps the request's own name (e.g. a concierge request) unless they changed the task.
      ...(editing && selectedService.id !== 'other' && selectedService.id === saved?.service.id
        ? { title: editing.request.serviceType, serviceType: editing.request.serviceType }
        : {}),
    };

    if (editing) {
      try {
        const { id, taskNumber, rejectedProviderIds } = editing.request;
        const address = { location: locationData, unit: unitOrApartment };
        if (editing.noShow) {
          await submitServiceRequest(requestPayload, address, undefined, editing.request);
          toast.success('Reported. Your request is back with other pros.');
        } else {
          await submitServiceRequest(requestPayload, address, { id, taskNumber, rejectedProviderIds });
          toast.success('Changes saved. Pros can see your updated request.');
        }
        onClose();
      } catch (error) {
        // Nothing was changed, so keep the form open with what they typed.
        console.error('Error saving the edited request:', error);
        toast.error(editing.noShow
          ? 'Your request was not posted again. Please try once more, or use Get help to reach us.'
          : 'Your changes were not saved. A pro may have just accepted this task; check it and try again.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      const outcome = await submitServiceRequest(requestPayload, { location: locationData, unit: unitOrApartment });
      if (outcome === 'needs-login') {
        toast.success("Task details saved! Please log in to connect with matching verified pros.");
        leaveTo('/auth?redirect=pending-task');
        return;
      }
      toast.success(`Request for "${requestPayload.serviceType}" posted! Matching pros will see it shortly.`);
      leaveTo('/tasks');
    } catch (error) {
      // Kept in the browser; the Tasks page retries posting it.
      console.error("Error creating request:", error);
      savePendingRequest(requestPayload);
      toast.error("We couldn't post your request just now. We'll retry from your Tasks page.");
      leaveTo('/tasks');
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div className={isPage ? 'w-full flex justify-center' : 'fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 overflow-hidden'}>
      {/* Backdrop (pop-up only) */}
      {!isPage && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-rich-black/70 backdrop-blur-md"
        />
      )}

      {/* Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ type: "spring", duration: 0.35 }}
        className={`relative z-10 bg-primary-bg border border-warm-gray rounded-3xl sm:rounded-[2rem] shadow-2xl max-w-4xl w-full overflow-hidden flex flex-col ${
          isPage ? 'max-h-full' : 'max-h-[92vh]'
        }`}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-warm-gray/60 shrink-0">
          <div className="flex items-center gap-3">
            {step !== 'selection' ? (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rich-black/70 hover:text-accent-gold transition-colors py-1.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>{stepIndex === 1 ? 'Back to Services' : 'Back'}</span>
              </button>
            ) : premium ? (
              <h2 className="text-base sm:text-lg font-black text-rich-black tracking-tight">
                Your <span className="premium-script text-2xl sm:text-3xl font-normal">Premium</span> request
              </h2>
            ) : (
              <h2 className="text-base sm:text-lg font-black text-rich-black tracking-tight">
                Add Your <span className="text-accent-gold">Service Request</span>
              </h2>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-full bg-accent-gold/15 text-accent-gold border border-accent-gold/30">
              {`Step ${stepIndex + 1}${selectedService ? ` of ${steps.length}` : ''}: ${STEP_LABELS[step]}`}
            </span>
            {!isPage && (<button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-rich-black/60 hover:text-rich-black flex items-center justify-center transition-colors cursor-pointer"
              title="Close"
            >
              <X size={16} />
            </button>)}
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 no-scrollbar">
          <AnimatePresence mode="wait">
            
            {/* STEP 1: OPTIONS UNBOXED (EXACTLY 3 PER ROW, RETAINING IMAGE DESIGN) */}
            {step === 'selection' && (
              <motion.div
                key="step-selection"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                {/* Search Bar */}
                <div className="max-w-md mx-auto">
                  <div className="relative">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-rich-black/40" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search services (e.g. indoor cleaning, mama fua, repairs...)"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold focus:ring-2 focus:ring-accent-gold/20 shadow-2xs"
                    />
                  </div>
                </div>

                {/* UNBOXED SERVICES GRID: 3 OPTIONS PER ROW */}
                <div className="grid grid-cols-3 gap-y-8 gap-x-2 sm:gap-x-6 sm:gap-y-10 pt-2 max-w-3xl mx-auto">
                  {filteredServices.map((service, index) => {
                    const Icon = service.IconComponent;
                    const isOther = service.id === 'other';

                    return (
                      <motion.button
                        key={service.id}
                        type="button"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.3) }}
                        whileHover={{ y: -4, scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => handleSelectService(service)}
                        className={`group flex flex-col items-center justify-start p-2 sm:p-3 transition-all cursor-pointer text-center relative border-0 bg-transparent rounded-2xl hover:bg-neutral-100/60 ${
                          isOther ? 'text-accent-gold' : ''
                        }`}
                      >
                        {/* Custom line-art icon directly unboxed */}
                        <div className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center mb-2 transition-transform duration-200 group-hover:scale-110">
                          <Icon size={56} className="shrink-0" />
                        </div>

                        {/* Task name only (NO AMOUNT LABELED) */}
                        <span className={`text-xs sm:text-sm font-semibold text-rich-black tracking-tight leading-snug group-hover:text-accent-gold transition-colors ${
                          isOther ? 'font-bold text-accent-gold' : ''
                        }`}>
                          {service.name}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* BUILD YOUR OWN REQUESTS: pick several services, then say what each one needs */}
            {(step === 'pick' || step === 'details') && (
              <motion.div key={`step-${step}`} initial={{ opacity: 0, x: 15 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -15 }}>
                {step === 'pick' ? (
                  <PickServices picked={picked} onToggle={togglePicked} onNext={() => (picked.length ? goNext() : toast.error('Please tap the services you need'))} />
                ) : (
                  <ServiceDetails
                    picked={picked}
                    details={details}
                    onDetail={(id, text) => setDetails((d) => ({ ...d, [id]: text }))}
                    onRemove={(service) => {
                      togglePicked(service);
                      if (picked.length === 1) setStep('pick');
                    }}
                    onAdd={() => setStep('pick')}
                    handover={handover}
                    onHandover={setHandover}
                    onNext={() => {
                      const missing = missingDetails(picked, details);
                      if (missing) toast.error(missing);
                      else goNext();
                    }}
                    boxClass={BOX}
                  />
                )}
              </motion.div>
            )}

            {/* MAKE IT YOURS: tailored choices for this service */}
            {step === 'tailor' && selectedService && journey && (
              <motion.div
                key="step-tailor"
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                className="space-y-4 max-w-2xl mx-auto"
              >
                <div className="text-center px-2">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-accent-gold/10 border border-accent-gold/30 flex items-center justify-center mb-2">
                    <selectedService.IconComponent size={46} />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-light text-rich-black">{journey.title}</h3>
                  <p className="text-xs sm:text-sm text-rich-black/55 mt-1">{journey.subtitle}</p>
                </div>

                <div className="bg-white border border-warm-gray rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-md space-y-5">
                  {journey.groups.map((g) => (
                    <div key={g.id}>
                      <p className="text-[11px] uppercase tracking-[0.18em] font-bold text-accent-gold mb-2">
                        {g.label}
                        <span className="normal-case tracking-normal font-medium text-rich-black/35 ml-1.5">
                          {g.pick === 'one' ? 'pick one' : 'pick any'}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {g.options.map((o) => {
                          const on = (preferences[g.id] || []).includes(o);
                          return (
                            <button
                              key={o}
                              type="button"
                              aria-pressed={on}
                              onClick={() => setPreferences((p) => togglePreference(p, g.id, o, g.pick))}
                              className={`px-3.5 py-2 rounded-full border text-xs sm:text-sm transition-all cursor-pointer flex items-center gap-1.5 ${
                                on
                                  ? 'bg-accent-gold border-accent-gold text-white shadow-sm'
                                  : 'bg-primary-bg/60 border-warm-gray text-rich-black/75 hover:border-accent-gold'
                              }`}
                            >
                              {on && <Check size={13} />}
                              {o}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {journey.notesPrompt && (
                    <textarea
                      rows={3}
                      value={tailorNotes}
                      onChange={(e) => setTailorNotes(e.target.value.slice(0, 500))}
                      placeholder={journey.notesPrompt}
                      aria-label="Anything else"
                      className={`${BOX} resize-y`}
                    />
                  )}

                  <button
                    type="button"
                    onClick={goNext}
                    className="w-full py-3.5 px-4 rounded-xl bg-rich-black hover:bg-black text-white text-sm font-black tracking-wide transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{hasChoices ? 'Continue' : 'Skip for now'}</span>
                    <ArrowRight size={14} className="text-accent-gold" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* HOW LONG (premium only): plan length */}
            {step === 'duration' && selectedService && (
              <motion.div
                key="step-duration"
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                className="space-y-4 max-w-2xl mx-auto"
              >
                <div className="text-center px-2">
                  <p className="premium-script text-4xl leading-none">Premium</p>
                  <h3 className="text-xl sm:text-2xl font-light text-rich-black mt-1">How long would you like Molly’s help?</h3>
                </div>

                <div className="bg-white border border-warm-gray rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-md space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {PREMIUM_MONTHS.map((m) => {
                      const on = premiumMonths === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setPremiumMonths(m)}
                          className={`rounded-2xl border-2 py-4 transition-all cursor-pointer ${
                            on ? 'border-accent-gold bg-accent-gold/10 shadow-sm' : 'border-warm-gray bg-primary-bg/50 hover:border-accent-gold/60'
                          }`}
                        >
                          <span className="block text-3xl font-light text-rich-black leading-none">{m === 12 ? 1 : m}</span>
                          <span className="block text-[11px] uppercase tracking-[0.18em] font-bold text-accent-gold mt-1.5">
                            {m === 12 ? 'year' : m === 1 ? 'month' : 'months'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={goNext}
                    className="w-full py-3.5 px-4 rounded-xl bg-rich-black hover:bg-black text-white text-sm font-black tracking-wide transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight size={14} className="text-accent-gold" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP: CLIENT INFORMATION (NO AMOUNT, UBER-LIKE LOCATION AUTOCOMPLETE, SCHEDULE DATE) */}
            {step === 'client-info' && selectedService && (
              <motion.div
                key="step-client-info"
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                className="space-y-4 max-w-2xl mx-auto"
              >
                {/* Header card with selected service */}
                <div className="bg-white border-2 border-accent-gold/40 rounded-2xl p-3.5 shadow-sm flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-accent-gold/10 flex items-center justify-center shrink-0 border border-accent-gold/30">
                      <selectedService.IconComponent size={44} />
                    </div>
                    <div className="text-left">
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-accent-gold block">
                        {isBuild ? 'Your request' : 'Selected Task'}
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-rich-black">
                        {isBuild ? servicesLabel(picked.length) : selectedService.name}
                      </h3>
                      {isBuild && <p className="text-left text-[11px] text-rich-black/55 mt-0.5">{picked.map((s) => s.name).join(' · ')}</p>}
                      {(premium || hasChoices) && (
                        <p className="text-[11px] text-rich-black/55 mt-0.5">
                          {premium && <>Premium · {premiumLabel(premiumMonths)} from {startLabel(scheduledDate)}</>}
                          {premium && hasChoices && ' · '}
                          {hasChoices && (
                            <button type="button" onClick={() => setStep('tailor')} className="text-accent-gold font-semibold hover:underline cursor-pointer">
                              Your choices ✓
                            </button>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={isBuild ? () => setStep('pick') : handleBackToSelection}
                    className="text-xs font-bold text-accent-gold hover:underline shrink-0 px-2.5 py-1 rounded-lg bg-accent-gold/10"
                  >
                    {isBuild ? 'Edit' : 'Change Task'}
                  </button>
                </div>

                {/* Request form: each box says what it is inside the box (no titles above) */}
                <form onSubmit={handleSubmitRequest} className="bg-white border border-warm-gray rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-md space-y-3">

                  {/* "Other": name the task first */}
                  {selectedService.id === 'other' && (
                    <input
                      type="text"
                      required
                      value={customTaskTitle}
                      onChange={(e) => setCustomTaskTitle(e.target.value)}
                      placeholder="Task name (e.g. Swimming pool cleaning)"
                      aria-label="Task name"
                      className={BOX}
                    />
                  )}

                  {/* 1. Task description (or the list, for shopping and errands) */}
                  {!isBuild && (<textarea
                    rows={isNotepad ? 9 : descriptionOptional ? 3 : 6}
                    required={!descriptionOptional}
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder={descriptionOptional ? `${descriptionPrompt} (optional)` : descriptionPrompt}
                    aria-label={descriptionPrompt}
                    className={isNotepad
                      ? 'w-full px-4 pt-[7px] pb-2 bg-[#FFFBEB] border border-accent-gold/40 rounded-xl text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold transition-all resize-y font-medium'
                      : `${BOX} resize-y leading-relaxed ${descriptionOptional ? 'min-h-[5rem]' : 'min-h-[9rem]'}`}
                    style={isNotepad ? {
                      lineHeight: '28px',
                      backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 27px, rgba(174,149,115,0.35) 27px, rgba(174,149,115,0.35) 28px)',
                      backgroundAttachment: 'local',
                      backgroundPosition: '0 7px',
                    } : undefined}
                  />)}

                  {selectedService?.category === 'tailoring' && (
                    <HandoverPicker value={handover} onChange={setHandover} />
                  )}

                  {/* 2. Name */}
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Name"
                    aria-label="Name"
                    autoComplete="name"
                    className={BOX}
                  />

                  {/* 3. Location, then 4. Apartment & house number */}
                  <LocationPicker
                    compact
                    value={locationData.fullAddress}
                    onChange={(selection) => setLocationData(selection)}
                    unitOrApartment={unitOrApartment}
                    onUnitChange={(unit) => setUnitOrApartment(unit)}
                  />

                  {/* 5 & 6. Date and time, side by side (premium: when the plan starts) */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className={`${BOX} !py-2 sm:!py-3 flex flex-col items-start sm:flex-row sm:items-center gap-0 sm:gap-2 cursor-pointer text-left`}>
                      <span className="text-[10px] sm:text-[inherit] text-rich-black/40 shrink-0 leading-tight">{premium ? 'Start date' : 'Date'}</span>
                      <input
                        type="date"
                        required
                        min={localIsoDate()}
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        aria-label={premium ? 'Start date' : 'Date'}
                        className="w-full min-w-0 bg-transparent text-rich-black focus:outline-none cursor-pointer"
                      />
                    </label>
                    <TimePicker
                      value={time}
                      onChange={setTime}
                      caption={premium ? 'Start time' : 'Time'}
                      className={`${BOX} !py-2 sm:!py-3 flex flex-col items-start sm:flex-row sm:items-center gap-0 sm:gap-2 text-left`}
                    />
                  </div>

                  {isBuild && (
                    <ServiceTimes picked={picked} time={time} times={times} onTime={(id, t) => setTimes((all) => ({ ...all, [id]: t }))} />
                  )}

                  {/* Submit */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3.5 px-4 rounded-xl bg-rich-black hover:bg-black text-white text-sm font-black tracking-wide transition-all shadow-md hover:shadow-lg active:scale-98 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <Send size={14} className="text-accent-gold" />
                          <span>{editing?.noShow ? 'Post again' : editing ? 'Save changes' : 'Ask Molly'}</span>
                          <ArrowRight size={14} className="text-accent-gold" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
