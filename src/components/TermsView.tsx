import { motion } from 'motion/react';
import { Shield, FileText, Scale, AlertCircle, Info, Lock, Gavel, UserCheck } from 'lucide-react';

import { useDeviceType } from '../hooks/useDeviceType';
import { CLIENT_SERVICE_CHARGE_KES, PROVIDER_FEE_KES } from '../lib/requestModel';

export default function TermsView() {
  const { isPhone, isTablet, isLaptop } = useDeviceType();
  const sections = [
    { id: 'acceptance', title: 'Acceptance of Terms', icon: UserCheck },
    { id: 'definitions', title: 'Definitions', icon: Info },
    { id: 'platform', title: 'The Task-Molly Platform', icon: Shield },
    { id: 'accounts', title: 'User Accounts & Eligibility', icon: Lock },
    { id: 'payment', title: 'Booking & Payment Terms', icon: FileText },
    { id: 'conduct', title: 'User Obligations & Conduct', icon: AlertCircle },
    { id: 'liability', title: 'Disclaimers & Liability', icon: Scale },
    { id: 'disputes', title: 'Dispute Resolution', icon: Gavel },
  ];

  return (
    <div className="h-full flex flex-col bg-white overflow-y-auto no-scrollbar">
      {/* Header */}
      <section className={`${isPhone ? 'p-6' : 'p-8 md:p-12'} bg-primary-bg/50 border-b border-warm-gray`}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-1 bg-accent-gold rounded-full" />
          <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-rich-black/40">Legal</h2>
        </div>
        <h1 className="text-3xl md:text-4xl font-light mb-4 text-rich-black">
          Terms of <span className="text-accent-gold font-medium">Service</span>
        </h1>
        <p className="text-sm text-rich-black/60 max-w-xl leading-relaxed">
          Last Updated: 2 January 2027. Please read these terms carefully before using the Task-Molly platform.
        </p>
      </section>

      {/* Content */}
      <div className={`flex-1 ${isPhone ? 'p-4' : 'p-6 md:p-12'} max-w-4xl mx-auto w-full`}>
        <div className={`space-y-${isPhone ? '8' : '12'}`}>
          {/* Section 1 */}
          <section id="acceptance" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <UserCheck size={20} />
              </div>
              <h3 className="text-xl font-medium">1. Acceptance of Terms</h3>
            </div>
            <div className={`prose prose-sm text-rich-black/70 leading-relaxed ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              <p>
                Welcome to Task-Molly, operated by TaskMolly Kenya Limited ("Task-Molly," "we," "us," or "our"). These Terms of Service ("Terms") constitute a legally binding agreement between you ("User," "you," or "your") and Task-Molly governing your access to and use of the Task-Molly website, mobile application, and related services (collectively, the "Platform").
              </p>
              <p className="mt-4">
                By registering for an account, continuing to sign in, or using the Platform in any manner, you acknowledge that you have read, understood, and agree to be bound by these Terms and our Privacy Policy. If you do not agree to these Terms, you must not access or use the Platform.
              </p>
            </div>
          </section>

          {/* Section 2 */}
          <section id="definitions" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <Info size={20} />
              </div>
              <h3 className="text-xl font-medium">2. Definitions</h3>
            </div>
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              {[
                { term: 'Client', def: 'A User who uses the Platform to seek, book, and pay for Services.' },
                { term: 'Tasker', def: 'A User who uses the Platform to offer, provide, and receive payment for Services as an independent contractor. The app also calls them providers or pros.' },
                { term: 'Services', def: 'The domestic, professional, or other tasks offered by Taskers and requested by Clients through the Platform.' },
                { term: 'Service Contract', def: 'The direct agreement between a Client and a Tasker for the provision of a specific Service.' }
              ].map((item, i) => (
                <div key={i} className="p-4 bg-primary-bg/50 rounded-2xl border border-warm-gray">
                  <span className="block text-xs font-bold uppercase tracking-widest text-accent-gold mb-1">{item.term}</span>
                  <p className="text-sm text-rich-black/70">{item.def}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section 3 */}
          <section id="platform" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <Shield size={20} />
              </div>
              <h3 className="text-xl font-medium">3. The Task-Molly Platform</h3>
            </div>
            <div className={`prose prose-sm text-rich-black/70 leading-relaxed ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              <p>
                Task-Molly is a technology platform that facilitates connections between Clients and independent Taskers. Task-Molly is not an employer, agency, or insurer. We do not provide the Services, employ, recommend, endorse, or control the Taskers. Taskers are independent contractors solely responsible for the manner, means, and quality of the Services they provide.
              </p>
              <p className="mt-4">
                Before a Tasker can take jobs in a service, they send us a selfie, an identity document and a permit, licence or certificate, and we look at these before approving them. "Verified" or "approved" means only that. It is not a background, criminal-record or reference check, and it is not a promise about how a Tasker will behave or how good their work will be. Clients should take sensible care, especially with children, older people, keys, cash and valuables.
              </p>
            </div>
          </section>

          {/* Section 4 */}
          <section id="accounts" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <Lock size={20} />
              </div>
              <h3 className="text-xl font-medium">4. User Accounts and Eligibility</h3>
            </div>
            <ul className={`space-y-3 ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              {[
                'You must be at least 18 years old and have the legal capacity to enter into a contract.',
                'You must provide accurate, current, and complete information during registration.',
                'You are responsible for safeguarding your password and for all activities under your account.',
                'You may only hold one account, and you may not create an account for anyone else.',
                'Taskers must send genuine, current documents and hold any licence their work legally requires.',
                'We may suspend or close an account that breaks these Terms, uses false documents or payment codes, does not turn up for jobs, or puts others at risk. You may ask us to close your account once you have no job under way.'
              ].map((text, i) => (
                <li key={i} className="flex gap-3 text-sm text-rich-black/70">
                  <span className="text-accent-gold font-bold">4.{i+1}</span>
                  {text}
                </li>
              ))}
            </ul>
          </section>

          {/* Section 5 */}
          <section id="payment" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <FileText size={20} />
              </div>
              <h3 className="text-xl font-medium">5. Booking and Payment Terms</h3>
            </div>
            <div className={`space-y-4 ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              <div className="p-5 bg-rich-black text-white rounded-3xl">
                <h4 className="text-xs font-bold uppercase tracking-widest text-accent-gold mb-2">You Agree the Price Between You</h4>
                <p className="text-sm text-white/70 leading-relaxed">
                  Taskers choose which requests to accept. The Tasker sets their own price and agrees it directly with the Client. Task-Molly does not set, ask for, track or guarantee the job price. The only amounts Task-Molly keeps track of are its own charges below.
                </p>
              </div>
              {[
                {
                  title: 'How a booking works',
                  text: "A request is offered for 3 hours to Taskers approved for that service or, for unlisted tasks, a related one. The Client can change it while it is waiting, and repost or cancel it if nobody accepts. When a Tasker accepts, the job is theirs, the Service Contract is between the two of them, and each can see the other's phone number until the job is signed off.",
                },
                {
                  title: 'Cancelling',
                  text: "A Tasker cannot withdraw after accepting. The Client can cancel until the start time, when the job moves to In progress by itself. For garments brought to a shop, that is when the Tasker receives them. After that, the job can only be completed, unless the Tasker does not turn up (see below). Task-Molly does not charge for a cancelled request.",
                },
                {
                  title: 'If a Tasker does not turn up',
                  text: "If the Tasker has not arrived 10 minutes after the start time, the Client can report that they did not turn up and post the request again for other Taskers. We look into each report and may suspend the Tasker. A false report breaks these Terms.",
                },
                {
                  title: 'Completing a job',
                  text: "The Tasker marks the job complete and the Client confirms it. The Client can report an issue before confirming. Reporting an issue tells us about it, but does not cancel the job or the Task-Molly charges.",
                },
                {
                  title: 'Premium requests',
                  text: "A Premium request covers a plan of 1, 3, 6 or 12 months and is one job. The Client and the Tasker agree the price and how it is paid over the plan. The Task-Molly charges below are due once, when the plan is completed.",
                },
                {
                  title: 'Shopping and errands',
                  text: "Money for goods, bills or errands passes directly between the Client and the Tasker. Task-Molly never holds it. Agree the amount and how receipts are shared before any money is sent.",
                },
                {
                  title: 'Paying the Tasker',
                  text: "The Client pays the Tasker's price directly to the Tasker, as agreed between them under the Service Contract. Task-Molly does not collect, hold, advance or pay out this money, and is not a party to the Service Contract. Any refund of the job price is between the Client and the Tasker.",
                },
                {
                  title: 'Task-Molly service charge (Clients)',
                  text: `After the Client confirms that a job is complete, the Client pays Task-Molly its service charge of KES ${CLIENT_SERVICE_CHARGE_KES} by M-Pesa, to the number shown in the app. This is for using the Platform and is separate from the job price. Task-Molly may review the charge from time to time; the charge in force when the Tasker accepts applies to that job.`,
                },
                {
                  title: 'Task-Molly platform fee (Taskers)',
                  text: `After marking a job complete, the Tasker pays Task-Molly its platform fee of KES ${PROVIDER_FEE_KES} by M-Pesa, to the number shown in the app, whatever the job price. Task-Molly may review the fee from time to time; the fee in force when the Tasker accepts applies to that job.`,
                },
                {
                  title: 'Taxes',
                  text: "Taskers are independent contractors and are responsible for all taxes on the job price and their earnings, including VAT where it applies. Task-Molly is responsible for the taxes on its own charges only. If Task-Molly becomes registered for VAT, its charges will include VAT or have it added, and the receipt will show it.",
                },
                {
                  title: 'M-Pesa payment codes',
                  text: "You pay by M-Pesa Send Money and enter the code from your M-Pesa message. Check the number and name before you send, because we cannot reverse M-Pesa payments. We check the codes afterwards. If we cannot find a payment, the app asks for it again. Entering a false code or someone else's code breaks these Terms.",
                },
                {
                  title: 'Unpaid charges',
                  text: 'Payments are made through third-party payment services, including M-Pesa. The app stays on an unfinished job, and then on its Task-Molly charge, until the job is marked or confirmed complete and an M-Pesa payment code is entered. A Client may close a job after its scheduled day if the Tasker has not marked it complete, and both charges are then due. Neither is due for a visit the Client has reported as missed. Task-Molly may suspend an account until any unpaid Task-Molly charge is settled.',
                },
              ].map((item) => (
                <div key={item.title}>
                  <h4 className="text-sm font-bold text-rich-black mb-1">{item.title}</h4>
                  <p className="text-sm text-rich-black/70 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section 6 */}
          <section id="conduct" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <AlertCircle size={20} />
              </div>
              <h3 className="text-xl font-medium">6. User Obligations and Conduct</h3>
            </div>
            <div className={`${isPhone ? 'pl-4' : 'pl-8 md:pl-14'} space-y-4`}>
              <p className="text-sm text-rich-black/70">You agree to use the Platform lawfully and ethically. You will not:</p>
              <div className="grid grid-cols-1 gap-2">
                {[
                  'Provide false information',
                  'Interfere with Platform operation',
                  'Harass or harm another User',
                  'Avoid Task-Molly charges on jobs found through the Platform',
                  'Enter false payment codes, documents or reviews',
                  "Share another User's phone number, address or photos without their consent",
                  'Use the Platform for illegal purposes'
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 bg-red-50 text-red-700 rounded-xl text-xs font-medium">
                    <div className="w-1.5 h-1.5 bg-red-400 rounded-full" />
                    {item}
                  </div>
                ))}
              </div>
              {[
                {
                  title: 'Reviews',
                  text: "After paying the service charge, a Client may review the Tasker once for that job. Reviews must be honest and about that job. They are shown to the Tasker and our admins and cannot be changed after sending. They are the Client's opinion, not ours, and we may remove a review that breaks these Terms.",
                },
                {
                  title: 'Open Forum',
                  text: "Posts and comments in the Open Forum are public and show no name. Each post disappears, with its comments, 24 hours after it was posted; we keep a hidden copy for a short time, as our Privacy Policy explains. Do not post anything unlawful, abusive or false, or anyone's personal details. Posts are the views of the people who write them, not ours or professional advice, and we may remove any of them.",
                },
                {
                  title: 'Messages',
                  text: "Messages, photos and locations sent in a task's chat can be seen by the other person on that task and by our admins, who may use them to look into a problem.",
                },
              ].map((item) => (
                <div key={item.title}>
                  <h4 className="text-sm font-bold text-rich-black mb-1">{item.title}</h4>
                  <p className="text-sm text-rich-black/70 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section 7 */}
          <section id="liability" className="scroll-mt-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <Scale size={20} />
              </div>
              <h3 className="text-xl font-medium">7. Disclaimers and Limitation of Liability</h3>
            </div>
            <div className={`space-y-4 ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              {[
                {
                  title: 'What we are responsible for',
                  text: "We are responsible for running the Platform with reasonable care and skill, and for our own Task-Molly charges.",
                },
                {
                  title: 'What we are not responsible for',
                  text: "The Service Contract is between the Client and the Tasker. As far as Kenyan law allows, Task-Molly is not responsible for the quality, safety, timing or legality of a Tasker's work; for a Client or Tasker who does not turn up, pay or behave properly; for loss, theft or damage to homes, garments, goods or money that a User causes; for deals or payments made directly between Users; or for what Users write in chats, reviews or the Open Forum.",
                },
                {
                  title: 'Responsibility between Users',
                  text: "The Tasker is responsible to the Client for their work and for any loss, damage or injury they cause. The Client is responsible to the Tasker for paying the agreed price, giving accurate details and providing a reasonably safe place to work.",
                },
                {
                  title: 'No insurance',
                  text: "Task-Molly does not insure jobs, homes, belongings, Clients or Taskers. Each User should arrange any cover they need.",
                },
                {
                  title: 'Availability',
                  text: "The Platform may sometimes be slow, unavailable or contain mistakes, and it relies on outside services such as M-Pesa, Google and internet providers. We do not promise that a request will find a Tasker or that a Tasker will get jobs.",
                },
                {
                  title: 'Limit of liability',
                  text: "To the maximum extent permitted by Kenyan law, Task-Molly's total liability to you shall be limited to the greater of (a) the total Task-Molly charges you paid in the 6 months before the claim, or (b) Five Thousand Kenya Shillings (KES 5,000).",
                },
                {
                  title: 'What these Terms do not limit',
                  text: "Nothing in these Terms limits liability for fraud, for death or personal injury caused by our negligence, or for anything else that the law does not allow us to limit. Your rights under the Consumer Protection Act, 2012, the Data Protection Act, 2019 and other Kenyan law still apply.",
                },
              ].map((item) => (
                <div key={item.title}>
                  <h4 className="text-sm font-bold text-rich-black mb-1">{item.title}</h4>
                  <p className="text-sm text-rich-black/70 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section 8 */}
          <section id="disputes" className="scroll-mt-20 pb-20">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-10 h-10 bg-accent-gold/10 rounded-xl flex items-center justify-center text-accent-gold">
                <Gavel size={20} />
              </div>
              <h3 className="text-xl font-medium">8. Dispute Resolution</h3>
            </div>
            <div className={`space-y-4 ${isPhone ? 'pl-4' : 'pl-8 md:pl-14'}`}>
              {[
                {
                  title: 'Between Clients and Taskers',
                  text: "Task-Molly encourages Clients and Taskers to resolve disputes directly and amicably. We may, at our sole discretion, attempt to facilitate a resolution but are under no obligation to do so.",
                },
                {
                  title: 'With Task-Molly',
                  text: "If you have a problem with the Platform or a Task-Molly charge, tap Get help or WhatsApp us on 0706220959 first, so we can try to put it right.",
                },
                {
                  title: 'Governing law',
                  text: "These Terms are governed by the laws of Kenya, and disputes that cannot be settled go to the courts of Kenya.",
                },
                {
                  title: 'Changes to these Terms',
                  text: "We may update these Terms. The date at the top shows the latest version. A change applies to jobs accepted after it is published, not to jobs already accepted.",
                },
              ].map((item) => (
                <div key={item.title}>
                  <h4 className="text-sm font-bold text-rich-black mb-1">{item.title}</h4>
                  <p className="text-sm text-rich-black/70 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
