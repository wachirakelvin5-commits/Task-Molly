import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  Search, 
  Calendar, 
  Send, 
  User, 
  Phone, 
  ArrowRight,
  Clock
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { auth } from '../firebase';
import { TIME_SLOTS, buildRequestPayload, localIsoDate, submitServiceRequest } from '../lib/requestForm';
import HandoverPicker from '../components/HandoverPicker';
import type { Handover } from '../lib/tailoring';
import { toast } from 'sonner';
import { savePendingRequest } from '../lib/pendingRequestService';
import { ALL_SERVICES_CATALOG, REQUEST_SERVICES, ServiceItem } from '../data/serviceCatalog';
import LocationAutocomplete, { LocationSelection } from '../components/LocationAutocomplete';

interface RequestServicePageProps {
  initialServiceId?: string;
  isModal?: boolean;
  onClose?: () => void;
}

export default function RequestServicePage({ initialServiceId, isModal = false, onClose }: RequestServicePageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Find initial service from props, URL param, or null
  const paramServiceId = initialServiceId || searchParams.get('service') || '';
  const initialMatch = ALL_SERVICES_CATALOG.find(
    s => s.id === paramServiceId || s.name.toLowerCase() === paramServiceId.toLowerCase()
  ) || null;

  // Step state: 'selection' (options grid like image) | 'client-info' (client details form)
  const [step, setStep] = useState<'selection' | 'client-info'>(initialMatch ? 'client-info' : 'selection');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(initialMatch);
  const [customTaskTitle, setCustomTaskTitle] = useState('');
  
  // Search filter for service options grid
  const [searchQuery, setSearchQuery] = useState('');

  // Form Fields for Client Information (NO AMOUNT)
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  
  // Uber-like location autocomplete state
  const [locationData, setLocationData] = useState<LocationSelection>({
    fullAddress: '',
    neighborhood: 'Kilimani',
    specificAddress: ''
  });
  const [unitOrApartment, setUnitOrApartment] = useState('');

  const [taskDescription, setTaskDescription] = useState('');

  // Schedule Date (ASAP removed, schedule date kept)
  const [scheduledDate, setScheduledDate] = useState(() => localIsoDate());
  const [scheduledTimeSlot, setScheduledTimeSlot] = useState<string>(TIME_SLOTS[0]);
  // Tailoring only: how the garments get to and from the tailor.
  const [handover, setHandover] = useState<Handover>('drop_off');

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Autofill user info if authenticated
  useEffect(() => {
    const currentUser = auth.currentUser;
    if (currentUser) {
      if (currentUser.displayName) setClientName(currentUser.displayName);
      if (currentUser.phoneNumber) setClientPhone(currentUser.phoneNumber);
    }
  }, []);

  // Update step if URL param changes
  useEffect(() => {
    const sId = searchParams.get('service');
    if (sId) {
      const match = ALL_SERVICES_CATALOG.find(s => s.id === sId || s.name.toLowerCase() === sId.toLowerCase());
      if (match) {
        setSelectedService(match);
        setStep('client-info');
      }
    }
  }, [searchParams]);

  // Filtered services
  const filteredServices = REQUEST_SERVICES.filter(service => {
    if (!searchQuery.trim()) return true;
    return service.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleSelectService = (service: ServiceItem) => {
    setSelectedService(service);
    setStep('client-info');
    if (!isModal) {
      setSearchParams({ service: service.id });
    }
  };

  const handleBackToSelection = () => {
    setStep('selection');
    if (!isModal) {
      setSearchParams({});
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) {
      toast.error('Please select a service');
      setStep('selection');
      return;
    }

    if (!clientName.trim()) {
      toast.error('Please enter your full name');
      return;
    }

    if (!clientPhone.trim()) {
      toast.error('Please enter your M-Pesa phone number');
      return;
    }

    if (!locationData.fullAddress.trim() && !locationData.specificAddress.trim()) {
      toast.error('Please search and select your location in Nairobi');
      return;
    }

    if (!unitOrApartment.trim()) {
      toast.error('Please add your apartment or building name and your house number');
      return;
    }

    if (!taskDescription.trim()) {
      toast.error('Please provide task description details');
      return;
    }

    setIsSubmitting(true);

    const requestPayload = buildRequestPayload({
      service: selectedService,
      customTitle: customTaskTitle,
      clientName,
      clientPhone,
      location: locationData,
      unitOrApartment,
      description: taskDescription,
      scheduledDate,
      scheduledTimeSlot,
      handover,
    });

    try {
      const outcome = await submitServiceRequest(requestPayload, { location: locationData, unit: unitOrApartment });
      if (outcome === 'needs-login') {
        toast.success("Task details saved! Please log in to connect with matching verified pros.");
        if (isModal && onClose) onClose();
        navigate('/auth?redirect=pending-task');
        return;
      }
      toast.success(`Request for "${requestPayload.serviceType}" posted! Matching pros will see it shortly.`);
      if (isModal && onClose) onClose();
      navigate('/tasks');
    } catch (error) {
      // Kept in the browser; the Tasks page retries posting it.
      console.error("Error creating request:", error);
      savePendingRequest(requestPayload);
      toast.error("We couldn't post your request just now. We'll retry from your Tasks page.");
      if (isModal && onClose) onClose();
      navigate('/tasks');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`min-h-screen bg-primary-bg ${isModal ? 'p-2 sm:p-4' : 'pt-24 pb-16 px-4 sm:px-6'}`}>
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* Top Navigation Bar */}
        <div className="flex items-center justify-between pb-2 border-b border-warm-gray/60">
          {step === 'client-info' ? (
            <button
              type="button"
              onClick={handleBackToSelection}
              className="inline-flex items-center gap-2 text-xs font-bold text-rich-black/70 hover:text-accent-gold transition-colors py-2 px-3 rounded-xl bg-white border border-warm-gray hover:border-accent-gold shadow-2xs cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Back to Services</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isModal && onClose) onClose();
                else navigate('/');
              }}
              className="inline-flex items-center gap-2 text-xs font-bold text-rich-black/70 hover:text-accent-gold transition-colors py-2 px-3 rounded-xl bg-white border border-warm-gray hover:border-accent-gold shadow-2xs cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Back to Home</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider font-extrabold px-3 py-1 rounded-full bg-accent-gold/15 text-accent-gold border border-accent-gold/30">
              {step === 'selection' ? 'Step 1: Choose Service' : 'Step 2: Client Information'}
            </span>
            {isModal && onClose && (
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-rich-black/60 hover:text-rich-black flex items-center justify-center transition-colors cursor-pointer"
                title="Close"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* STEP 1: SERVICE SELECTION - UNBOXED, 3 OPTIONS PER ROW */}
        <AnimatePresence mode="wait">
          {step === 'selection' && (
            <motion.div
              key="service-selection-grid"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Title & Search bar */}
              <div className="text-center space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black text-rich-black tracking-tight">
                  Add Your <span className="text-accent-gold">Service Request</span>
                </h1>
                <p className="text-xs sm:text-sm text-rich-black/60 max-w-lg mx-auto">
                  Select a task to get matched with verified, top-rated service providers across Nairobi
                </p>

                {/* Filter / Search input */}
                <div className="max-w-md mx-auto pt-2">
                  <div className="relative">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-rich-black/40" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search services (e.g. indoor cleaning, mama fua, repairs...)"
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold focus:ring-2 focus:ring-accent-gold/20 shadow-2xs transition-all"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-rich-black/40 hover:text-rich-black"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* UNBOXED SERVICES GRID: EXACTLY THREE OPTIONS PER ROW */}
              <div className="grid grid-cols-3 gap-y-9 gap-x-2 sm:gap-x-8 sm:gap-y-12 pt-4 max-w-3xl mx-auto">
                {filteredServices.map((service, index) => {
                  const Icon = service.IconComponent;
                  const isOther = service.id === 'other';

                  return (
                    <motion.button
                      key={service.id}
                      type="button"
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: Math.min(index * 0.02, 0.3) }}
                      whileHover={{ y: -5, scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => handleSelectService(service)}
                      className={`group flex flex-col items-center justify-start p-2 sm:p-4 rounded-2xl transition-all cursor-pointer text-center relative border-0 bg-transparent hover:bg-neutral-100/60 ${
                        isOther ? 'text-accent-gold' : ''
                      }`}
                    >
                      {/* Unboxed line-art icon */}
                      <div className="w-16 h-16 sm:w-22 sm:h-22 flex items-center justify-center mb-2.5 transition-transform duration-300 group-hover:scale-110">
                        <Icon size={64} className="shrink-0" />
                      </div>

                      {/* Task Name only (NO AMOUNT LABELED) */}
                      <span className={`text-xs sm:text-sm font-semibold text-rich-black tracking-tight leading-snug group-hover:text-accent-gold transition-colors ${
                        isOther ? 'font-bold text-accent-gold' : ''
                      }`}>
                        {service.name}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {filteredServices.length === 0 && (
                <div className="text-center py-12 bg-white rounded-3xl border border-warm-gray p-6 space-y-3">
                  <p className="text-sm text-rich-black/60">
                    No exact service matching "{searchQuery}".
                  </p>
                  <button
                    onClick={() => {
                      const otherService = ALL_SERVICES_CATALOG.find(s => s.id === 'other')!;
                      handleSelectService(otherService);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-rich-black text-white rounded-xl text-xs font-bold hover:bg-black transition-colors"
                  >
                    <span>Request as "Other" Custom Task</span>
                    <ArrowRight size={14} className="text-accent-gold" />
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* STEP 2: CLIENT INFORMATION PAGE (UBER-LIKE LOCATION AUTOCOMPLETE, SCHEDULE DATE, NO AMOUNT) */}
          {step === 'client-info' && selectedService && (
            <motion.div
              key="client-info-form"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Selected Service Card Header */}
              <div className="bg-white border-2 border-accent-gold/40 rounded-3xl p-4 sm:p-5 shadow-lg flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-accent-gold/10 flex items-center justify-center shrink-0 border border-accent-gold/30">
                    <selectedService.IconComponent size={52} />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-accent-gold block">
                      Selected Task
                    </span>
                    <h2 className="text-base sm:text-xl font-black text-rich-black">
                      {selectedService.name}
                    </h2>
                    <p className="text-xs text-rich-black/50">
                      Task Molly Verified On-Demand Services
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleBackToSelection}
                  className="text-xs font-bold text-accent-gold hover:underline shrink-0 px-3 py-1.5 rounded-xl bg-accent-gold/10 hover:bg-accent-gold/20 transition-colors"
                >
                  Change Task
                </button>
              </div>

              {/* Main Client Information Form */}
              <form onSubmit={handleSubmitRequest} className="bg-white border border-warm-gray rounded-3xl p-5 sm:p-7 shadow-xl space-y-5">
                
                {/* Optional Custom Task Title for 'Other' option */}
                {selectedService.id === 'other' && (
                  <div className="p-4 bg-accent-gold/10 border border-accent-gold/40 rounded-2xl space-y-1">
                    <label className="block text-xs font-black uppercase tracking-wider text-rich-black">
                      Specify Your Custom Task Name <span className="text-accent-gold">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customTaskTitle}
                      onChange={(e) => setCustomTaskTitle(e.target.value)}
                      placeholder="e.g. Swimming Pool Maintenance, Generator Service..."
                      className="w-full p-2.5 bg-white border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold"
                    />
                  </div>
                )}

                {/* 1. CLIENT NAME */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-rich-black/80 mb-1 flex items-center gap-1.5">
                    <User size={14} className="text-accent-gold" />
                    <span>Client Name</span>
                    <span className="text-accent-gold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Kelvin Wachira"
                    className="w-full p-3 bg-primary-bg/40 border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold focus:ring-2 focus:ring-accent-gold/20 transition-all font-medium"
                  />
                </div>

                {/* 2. MPESA PHONE NUMBER */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-rich-black/80 mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Phone size={14} className="text-accent-gold" />
                      <span>M-Pesa Phone Number</span>
                      <span className="text-accent-gold">*</span>
                    </span>
                    <span className="text-[10px] font-bold text-accent-gold uppercase tracking-wider">
                      For Provider Contact & Verification
                    </span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="0712 345 678 or +254 712 345 678"
                    className="w-full p-3 bg-primary-bg/40 border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black font-mono placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold focus:ring-2 focus:ring-accent-gold/20 transition-all font-medium"
                  />
                </div>

                {/* 3. CLIENT LOCATION - UBER-LIKE AUTOCOMPLETE */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-rich-black/80 mb-1">
                    Client Location in Nairobi <span className="text-accent-gold">*</span>
                  </label>
                  <LocationAutocomplete
                    value={locationData.fullAddress}
                    onChange={(selection) => setLocationData(selection)}
                    unitOrApartment={unitOrApartment}
                    onUnitChange={(unit) => setUnitOrApartment(unit)}
                    placeholder="Search address, estate, building, or road (e.g. Sarit Centre, Kilimani, Karen...)"
                  />
                </div>

                {/* 4. DESCRIPTION BOX */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-rich-black/80 mb-1 flex items-center justify-between">
                    <span>Task Description & Requirements</span>
                    <span className="text-accent-gold">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder={selectedService?.descriptionPrompt || "Provide details about what you need done, any specific requirements, number of rooms, materials, or special requests..."}
                    className="w-full p-3 bg-primary-bg/40 border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold transition-all resize-y leading-relaxed font-normal"
                  />
                </div>

                {selectedService?.category === 'tailoring' && (
                  <HandoverPicker value={handover} onChange={setHandover} />
                )}

                {/* 5. SCHEDULE DATE & TIME (ASAP removed, schedule date kept) */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-black uppercase tracking-wider text-rich-black/80 flex items-center gap-1.5">
                    <Calendar size={14} className="text-accent-gold" />
                    <span>Schedule Date & Preferred Arrival Time</span>
                    <span className="text-accent-gold">*</span>
                  </label>

                  {/* Quick date chips */}
                  <div className="flex items-center gap-2">
                    {[
                      { label: 'Today', daysAhead: 0 },
                      { label: 'Tomorrow', daysAhead: 1 },
                      { label: 'In 2 Days', daysAhead: 2 }
                    ].map((chip) => {
                      const iso = localIsoDate(chip.daysAhead);
                      const isSelected = scheduledDate === iso;

                      return (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => setScheduledDate(iso)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-accent-gold text-white shadow-xs'
                              : 'bg-neutral-100 hover:bg-neutral-200 text-rich-black/70'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold text-rich-black/60 uppercase mb-1">
                        Preferred Date
                      </label>
                      <input
                        type="date"
                        required
                        min={localIsoDate()}
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full p-3 bg-primary-bg/40 border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black focus:outline-none focus:border-accent-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-rich-black/60 uppercase mb-1 flex items-center gap-1">
                        <Clock size={11} className="text-accent-gold" />
                        <span>Arrival Time Slot</span>
                      </label>
                      <select
                        value={scheduledTimeSlot}
                        onChange={(e) => setScheduledTimeSlot(e.target.value)}
                        className="w-full p-3 bg-primary-bg/40 border border-warm-gray rounded-2xl text-xs sm:text-sm text-rich-black focus:outline-none focus:border-accent-gold cursor-pointer font-medium"
                      >
                        {TIME_SLOTS.map(slot => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* SUBMIT BUTTON */}
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-4 px-6 rounded-2xl bg-rich-black hover:bg-black text-white text-xs sm:text-sm font-black uppercase tracking-wider transition-all shadow-lg hover:shadow-xl active:scale-98 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Send size={16} className="text-accent-gold" />
                        <span>Submit Service Request</span>
                        <ArrowRight size={16} className="text-accent-gold" />
                      </>
                    )}
                  </button>
                  <p className="text-[11px] text-center text-rich-black/50 mt-2">
                    Verified Task Molly pros in your area will review your request and connect with you directly.
                  </p>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
