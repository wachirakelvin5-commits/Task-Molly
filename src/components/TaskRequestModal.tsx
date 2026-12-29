import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowLeft, Search, Send, ArrowRight, Check, CalendarDays } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebase';
import { clockTime, type Meridiem } from '../lib/clockTime';
import { buildRequestPayload, localIsoDate, submitServiceRequest } from '../lib/requestForm';
import { requestToForm } from '../lib/editRequest';
import type { RequestContact } from '../lib/requestContact';
import HandoverPicker from './HandoverPicker';
import TimeEntry from './TimeEntry';
import type { Handover } from '../lib/tailoring';
import { toast } from 'sonner';
import { savePendingRequest } from '../lib/pendingRequestService';
import { REQUEST_SERVICES, ServiceItem, findService } from '../data/serviceCatalog';
import LocationAutocomplete, { LocationSelection } from './LocationAutocomplete';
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
  editing?: { request: Record<string, any>; contact: RequestContact | null };
}

// The request journey: choose a service → make it yours (tailored services) →
// how long (premium only) → your details.
type Step = 'selection' | 'tailor' | 'duration' | 'client-info';
const STEP_LABELS: Record<Step, string> = {
  selection: 'Choose service',
  tailor: 'Make it yours',
  duration: 'How long',
  'client-info': 'Your details',
};

function stepsFor(serviceId: string | undefined, premium: boolean): Step[] {
  const steps: Step[] = ['selection'];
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
  const initialMatch = saved ? saved.service : initialService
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
  const [time, setTime] = useState(saved?.time ?? '');
  const [meridiem, setMeridiem] = useState<Meridiem | null>(saved?.meridiem ?? null);
  // Tailoring only: how the garments get to and from the tailor.
  const [handover, setHandover] = useState<Handover>(saved?.handover ?? 'drop_off');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
  const goNext = () => setStep(steps[Math.min(stepIndex + 1, steps.length - 1)]);
  const goBack = () => setStep(steps[Math.max(stepIndex - 1, 0)]);

  const filteredServices = REQUEST_SERVICES.filter(service => {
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

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) {
      toast.error('Please select a service');
      setStep('selection');
      return;
    }

    if (!taskDescription.trim() && !hasChoices) {
      toast.error(isNotepad ? 'Please type your list' : `Please fill in: ${descriptionPrompt}`);
      return;
    }

    if (!clientName.trim()) {
      toast.error('Please enter your name');
      return;
    }

    if (!locationData.fullAddress.trim() && !locationData.specificAddress.trim()) {
      toast.error('Please search and select your location in Nairobi');
      return;
    }

    if (!unitOrApartment.trim()) {
      toast.error('Please add your building or landmark and house number');
      return;
    }

    const scheduledTimeSlot = clockTime(time, meridiem);
    if (!scheduledTimeSlot) {
      toast.error(clockTime(time, 'AM') ? 'Please choose AM or PM' : 'Please type a time from 1:00 to 12:59, e.g. 9:30');
      return;
    }

    setIsSubmitting(true);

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
        scheduledTimeSlot,
        handover,
      }),
      ...journeyFields(selectedService.id, preferences, premium ? premiumMonths : null),
      // Re-edit keeps what the form doesn't ask for: a guide budget, and the request's own name
      // (e.g. a concierge request) unless they changed the task.
      ...(editing && Number(editing.request.budget) > 0 ? { budget: Number(editing.request.budget) } : {}),
      ...(editing && selectedService.id !== 'other' && selectedService.id === saved?.service.id
        ? { title: editing.request.serviceType, serviceType: editing.request.serviceType }
        : {}),
    };

    if (editing) {
      try {
        const { id, taskNumber, rejectedProviderIds } = editing.request;
        await submitServiceRequest(requestPayload, { location: locationData, unit: unitOrApartment }, { id, taskNumber, rejectedProviderIds });
        toast.success('Changes saved. Pros can see your updated request.');
        onClose();
      } catch (error) {
        // Nothing was changed, so keep the form open with what they typed.
        console.error('Error saving the edited request:', error);
        toast.error('Your changes were not saved. A pro may have just accepted this task; check it and try again.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      const outcome = await submitServiceRequest(requestPayload, { location: locationData, unit: unitOrApartment });
      if (outcome === 'needs-login') {
        toast.success("Task details saved! Please log in to connect with matching verified pros.");
        onClose();
        navigate('/auth?redirect=pending-task');
        return;
      }
      toast.success(`Request for "${requestPayload.serviceType}" posted! Matching pros will see it shortly.`);
      onClose();
      navigate('/tasks');
    } catch (error) {
      // Kept in the browser; the Tasks page retries posting it.
      console.error("Error creating request:", error);
      savePendingRequest(requestPayload);
      toast.error("We couldn't post your request just now. We'll retry from your Tasks page.");
      onClose();
      navigate('/tasks');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPage = layout === 'page';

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

            {/* HOW LONG (premium only): plan length and start date */}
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

                  <label className={`${BOX} flex items-center gap-3 cursor-pointer`}>
                    <CalendarDays size={16} className="text-accent-gold shrink-0" />
                    <span className="text-rich-black/45 shrink-0">Start date</span>
                    <input
                      type="date"
                      min={localIsoDate()}
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      aria-label="Start date"
                      className="w-full min-w-0 bg-transparent text-rich-black focus:outline-none cursor-pointer"
                    />
                  </label>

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
                    <div>
                      <span className="text-[9px] uppercase tracking-wider font-extrabold text-accent-gold block">
                        Selected Task
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-rich-black">
                        {selectedService.name}
                      </h3>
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
                    onClick={handleBackToSelection}
                    className="text-xs font-bold text-accent-gold hover:underline shrink-0 px-2.5 py-1 rounded-lg bg-accent-gold/10"
                  >
                    Change Task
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
                  <textarea
                    rows={isNotepad ? 9 : hasChoices ? 3 : 6}
                    required={!hasChoices}
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder={hasChoices ? `${descriptionPrompt} (optional)` : descriptionPrompt}
                    aria-label={descriptionPrompt}
                    className={isNotepad
                      ? 'w-full px-4 pt-[7px] pb-2 bg-[#FFFBEB] border border-accent-gold/40 rounded-xl text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold transition-all resize-y font-medium'
                      : `${BOX} resize-y leading-relaxed ${hasChoices ? 'min-h-[5rem]' : 'min-h-[9rem]'}`}
                    style={isNotepad ? {
                      lineHeight: '28px',
                      backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 27px, rgba(174,149,115,0.35) 27px, rgba(174,149,115,0.35) 28px)',
                      backgroundAttachment: 'local',
                      backgroundPosition: '0 7px',
                    } : undefined}
                  />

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
                  <LocationAutocomplete
                    compact
                    value={locationData.fullAddress}
                    onChange={(selection) => setLocationData(selection)}
                    unitOrApartment={unitOrApartment}
                    onUnitChange={(unit) => setUnitOrApartment(unit)}
                    placeholder="Location"
                  />

                  {/* 5 & 6. Date and time, side by side (premium: start date was chosen in "How long") */}
                  <div className={premium ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-2 gap-3'}>
                    {!premium && <label className={`${BOX} !py-2 sm:!py-3 flex flex-col items-start sm:flex-row sm:items-center gap-0 sm:gap-2 cursor-pointer text-left`}>
                      <span className="text-[10px] sm:text-[inherit] text-rich-black/40 shrink-0 leading-tight">Date</span>
                      <input
                        type="date"
                        required
                        min={localIsoDate()}
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        aria-label="Date"
                        className="w-full min-w-0 bg-transparent text-rich-black focus:outline-none cursor-pointer"
                      />
                    </label>}
                    <div className={`${BOX} !py-2 sm:!py-3 flex flex-col items-start sm:flex-row sm:items-center gap-0 sm:gap-2 text-left`}>
                      <span className="text-[10px] sm:text-[inherit] text-rich-black/40 shrink-0 leading-tight">Time</span>
                      <TimeEntry time={time} onTimeChange={setTime} meridiem={meridiem} onMeridiemChange={setMeridiem} />
                    </div>
                  </div>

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
                          <span>{editing ? 'Save changes' : 'Ask Molly'}</span>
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
