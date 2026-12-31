import { ReactNode, useState } from 'react';
import { Briefcase, CalendarClock, Clock, Droplet, Hammer, MapPin, MessageSquare, Scissors, Shirt, Sparkles, Truck, Zap } from 'lucide-react';
import { auth } from '../firebase';
import { CLIENT_SERVICE_CHARGE_KES, PROVIDER_FEE_KES, RequestStatus, STATUS_LABELS, showsServiceCharge, getServiceCategory, toDate } from '../lib/serviceRequests';
import { cookingMenu } from '../lib/cookingMenu';
import { chatRole } from '../lib/taskChat';
import { taskRef } from '../lib/taskRef';
import { isTailoring, tailoringSummary } from '../lib/tailoring';
import { useRequestContact } from '../hooks/useRequestContact';
import ClientContactLine, { PhoneLink } from './ClientContactLine';
import { TaskChatModal } from './TaskChat';

const CATEGORY_ICONS: Record<string, typeof Briefcase> = {
  'Cleaning & Domestic': Sparkles,
  'Plumbing & Water': Droplet,
  'Electrical & Solar': Zap,
  'Repairs & Fundi': Hammer,
  'Outdoor & Relocation': Truck,
  'Tailoring & Alterations': Scissors,
};

// Ribbon and badge colours, all from the brand's gold, sand and black, warmed or cooled to tell stages apart.
export const STATUS_STYLES: Record<RequestStatus, string> = {
  pending: 'bg-[#F5EBDA] text-[#7A5F36] border-[#E3D2B4]', // honey sand
  accepted: 'bg-[#E8D6B8] text-[#5E4521] border-[#D3BB93]', // deep sand
  assigned: 'bg-[#7D6544] text-[#FFF9EF] border-[#7D6544]', // bronze
  'in-progress': 'bg-[#1E1E1E] text-[#D9C29A] border-[#1E1E1E]', // black and gold
  'awaiting-confirmation': 'bg-[#F3DCCB] text-[#87431F] border-[#E2BFA6]', // terracotta: needs the client
  completed: 'bg-[#E6E9DA] text-[#4D5A35] border-[#CED4BA]', // olive
  cancelled: 'bg-[#F2DEDA] text-[#8A3A30] border-[#E0BFB8]', // clay red
};
const BADGE_STYLE = 'bg-[#EFEAE1] text-[#665A47] border-warm-gray';

interface RequestCardProps {
  request: any;
  /** Whose view this is: each side sees Task Molly's own charge to them, never the job price. */
  side: 'client' | 'provider';
  /** Overrides the status badge text, e.g. "Provider not found". */
  badge?: string;
  /** One-line explanation of where the request stands and what happens next. */
  note?: ReactNode;
  children?: ReactNode;
  /** Fill the space it is given (one card per screen) instead of sizing to its content. */
  fill?: boolean;
  /**
   * 'new' is the New-tasks layout: the status runs as a ribbon across the top, the task name
   * stays on one line, then location, the scheduled time, a description box that takes the free space, and the
   * service charge just above the buttons. Once the job is under way, the buttons sit one per row
   * with the message button last.
   */
  layout?: 'standard' | 'new';
  /** Extra words after the status in the ribbon, e.g. "2h 40m left". */
  ribbonDetail?: string;
  /** Listed so cards can be rendered in lists (the project has no React type package). */
  key?: string;
}

export default function RequestCard({ request, side, badge, note, children, fill, layout = 'standard', ribbonDetail }: RequestCardProps) {
  const category = request.serviceCategory || getServiceCategory(request.serviceType);
  const Icon = CATEGORY_ICONS[category] || Briefcase;
  const status = (request.status || 'pending') as RequestStatus;
  const posted = toDate(request.createdAt);
  const ref = taskRef(request);
  const tailoring = isTailoring(request) ? tailoringSummary(request) : [];

  // Chat between the client and the provider, once a provider has taken the task.
  const user = auth.currentUser;
  const role = chatRole(request, user?.uid);
  const [chatOpen, setChatOpen] = useState(false);
  // The client and the provider who took the request see the full address; everyone else just the area.
  const contact = useRequestContact(request);
  const myName =
    (role === 'client' ? request.clientName : request.providerName) || user?.displayName || (role === 'client' ? 'Client' : 'Provider');
  const otherName = role === 'client' ? request.providerName || 'Your provider' : request.clientName || 'Your client';

  const chat = chatOpen && role && user && (
    <TaskChatModal
      request={request}
      me={{ uid: user.uid, role, name: myName }}
      otherName={otherName}
      onClose={() => setChatOpen(false)}
    />
  );
  const messageButton = (
    <CardButton onClick={() => setChatOpen(true)}>
      <span className="inline-flex max-w-full items-center gap-1.5">
        <MessageSquare size={13} className="shrink-0" />
        <span className="truncate">Message {role === 'client' ? 'provider' : 'client'}</span>
      </span>
    </CardButton>
  );
  const tailoringChips = tailoring.length > 0 && (
    <div className="flex flex-wrap gap-1.5 shrink-0" data-testid="tailoring-details">
      {tailoring.map((line) => (
        <span key={line} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-gold/10 border border-accent-gold/25 text-[10px] font-bold text-rich-black/80">
          <Shirt size={11} className="text-accent-gold" /> {line}
        </span>
      ))}
    </div>
  );

  const charge = showsServiceCharge(request) && (
    <div data-testid="service-charge" className="flex items-center justify-between text-[11px] px-3 py-2 rounded-xl bg-accent-gold/10 border border-accent-gold/25">
      <span className="font-semibold text-rich-black/70">Task Molly {side === 'client' ? 'service charge' : 'platform fee'}</span>
      <span className="font-black text-rich-black">KES {side === 'client' ? CLIENT_SERVICE_CHARGE_KES : PROVIDER_FEE_KES}</span>
    </div>
  );

  if (layout === 'new') {
    // The cook sees the client's favourite dishes first, not at the end of the description.
    const menu = side === 'provider' ? cookingMenu(request) : null;
    const words = menu ? menu.words : request.description;
    const underWay = ['assigned', 'in-progress', 'awaiting-confirmation'].includes(status);
    // 'accepted' only comes from older versions of the app: the client still confirms those.
    const ribbonStatus = status === 'accepted' && side === 'client' ? 'pending' : status;
    const statusText = badge
      || (status === 'accepted' && side === 'provider' && 'Waiting for the client')
      || (status === 'assigned' && side === 'client' && `${request.providerName || 'A provider'} accepted your request`)
      || STATUS_LABELS[ribbonStatus] || status;
    return (
      <div
        data-testid="request-card"
        data-status={status}
        data-layout="new"
        className={`bg-white border border-warm-gray rounded-[1.75rem] shadow-sm overflow-hidden flex flex-col ${fill ? 'h-full' : ''}`}
      >
        {/* Status ribbon tied across the top of the card */}
        <div
          data-testid="status-ribbon"
          className={`px-5 py-2 border-b text-[10px] font-black uppercase tracking-wider flex items-center gap-2 shrink-0 ${ribbonDetail ? 'justify-between' : 'justify-center'} ${badge ? BADGE_STYLE : STATUS_STYLES[ribbonStatus]}`}
        >
          <span className="truncate">{statusText}</span>
          {ribbonDetail && <span className="shrink-0 normal-case tracking-normal font-bold opacity-80">{ribbonDetail}</span>}
        </div>

        <div className={`px-5 py-4 flex flex-col gap-2.5 ${fill ? 'flex-1 min-h-0 overflow-y-auto no-scrollbar' : ''}`}>
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-2xl bg-primary-bg flex items-center justify-center text-accent-gold border border-warm-gray/60 shrink-0">
              <Icon size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[9px] uppercase tracking-wider font-extrabold text-accent-gold block truncate">
                {category}
                {ref && <span className="ml-1.5 normal-case tracking-normal font-semibold text-rich-black/40">#{ref}</span>}
              </span>
              <h3 className="text-sm font-bold text-rich-black leading-snug truncate" title={request.serviceType}>{request.serviceType || 'Service request'}</h3>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0 text-[12px] text-rich-black/70">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin size={14} className="text-accent-gold shrink-0" />
              <span className="truncate">{contact?.address || request.location || 'Nairobi'}</span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0" data-testid="scheduled-time">
              <CalendarClock size={14} className="text-accent-gold shrink-0" aria-label="Scheduled for" />
              <span className="truncate">{request.scheduledTime || request.urgency || 'Time not set'}</span>
            </div>
            {side === 'provider' && <ClientContactLine contact={contact} />}
            {side === 'client' && underWay && request.providerPhone && (
              <div data-testid="provider-phone"><PhoneLink number={String(request.providerPhone)} /></div>
            )}
          </div>

          {(underWay || side === 'provider') && tailoringChips}

          {/* The description box takes the free space, even when the description is short. Under way it
              can shrink further, so the extra rows of buttons still fit on a small phone. */}
          <div
            data-testid="description-box"
            className={`text-xs text-rich-black/75 italic leading-relaxed whitespace-pre-line bg-primary-bg/70 border border-warm-gray/60 rounded-2xl px-3 py-2.5 overflow-y-auto no-scrollbar ${fill ? 'flex-1' : ''} ${underWay ? 'min-h-[2.5rem]' : 'min-h-[7rem]'}`}
          >
            {menu && (
              <div data-testid="favourite-dishes" className={`not-italic ${words ? 'mb-2' : ''}`}>
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-accent-gold">Favourite dishes</p>
                {menu.dishes.map(({ label, value }) => (
                  <p key={label}><b className="text-rich-black">{label}:</b> {value}</p>
                ))}
              </div>
            )}
            {words ? `"${words}"` : !menu && <span className="not-italic text-rich-black/35">No description added.</span>}
          </div>

          {/* Service charge sits just above the buttons */}
          <div className="flex flex-col gap-2 shrink-0">
            {charge}
            {underWay ? (
              <div className="grid gap-2">
                {children}
                {role && messageButton}
              </div>
            ) : (
              // Once a pro has accepted, the client can message them to agree the price before confirming.
              (children || role) && (
                <div className="flex flex-wrap gap-2">
                  {children}
                  {role && messageButton}
                </div>
              )
            )}
          </div>
        </div>
        {chat}
      </div>
    );
  }

  return (
    <div
      data-testid="request-card"
      data-status={status}
      className={`bg-white border border-warm-gray hover:border-accent-gold/50 rounded-[1.75rem] p-5 shadow-sm transition-all flex flex-col gap-3 ${fill ? 'h-full overflow-y-auto no-scrollbar' : ''}`}
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-primary-bg flex items-center justify-center text-accent-gold border border-warm-gray/60 shrink-0">
          <Icon size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-[9px] uppercase tracking-wider font-extrabold text-accent-gold block">
            {category}
            {ref && <span className="ml-1.5 normal-case tracking-normal font-semibold text-rich-black/40">#{ref}</span>}
          </span>
          <h3 className="text-sm font-bold text-rich-black leading-snug break-words">{request.serviceType || 'Service request'}</h3>
        </div>
        <span className={`shrink-0 px-2.5 py-1 rounded-full border text-[9px] font-black uppercase tracking-wider ${badge ? BADGE_STYLE : STATUS_STYLES[status]}`}>
          {badge || STATUS_LABELS[status] || status}
        </span>
      </div>

      {request.description && (
        <p className={`text-xs text-rich-black/70 italic leading-relaxed whitespace-pre-line ${fill ? '' : 'line-clamp-3'}`}>"{request.description}"</p>
      )}

      <div className="grid grid-cols-2 gap-2 text-[11px] text-rich-black/60">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin size={12} className="text-accent-gold shrink-0" />
          <span className="truncate">{contact?.address || request.location || 'Nairobi'}</span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock size={12} className="text-accent-gold shrink-0" />
          <span className="truncate">{request.scheduledTime || request.urgency || 'ASAP'}</span>
        </div>
        <div className="col-span-2 text-rich-black/40">{posted ? `Posted ${posted.toLocaleDateString()}` : 'Posting…'}</div>
      </div>

      {charge}

      {tailoringChips}

      {note && (
        <div className="text-xs text-rich-black/80 bg-primary-bg/70 border border-warm-gray/60 rounded-2xl px-3 py-2.5 leading-relaxed">
          {note}
        </div>
      )}

      {(children || role) && (
        <div className={`flex flex-wrap gap-2 pt-1 ${fill ? 'mt-auto' : ''}`}>
          {children}
          {role && messageButton}
        </div>
      )}

      {chat}
    </div>
  );
}

const BUTTON_STYLES = {
  primary: 'bg-rich-black hover:bg-black text-accent-gold border-rich-black',
  secondary: 'bg-white hover:bg-neutral-50 text-rich-black border-warm-gray hover:border-accent-gold',
  danger: 'bg-white hover:bg-red-50 text-red-600 border-red-200',
};

export function CardButton({
  onClick,
  disabled,
  variant = 'secondary',
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  variant?: keyof typeof BUTTON_STYLES;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex-1 min-w-[120px] py-2.5 px-4 rounded-xl border text-xs font-black tracking-wide transition-all active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${BUTTON_STYLES[variant]}`}
    >
      {children}
    </button>
  );
}
