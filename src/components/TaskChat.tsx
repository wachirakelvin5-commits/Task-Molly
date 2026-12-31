import { useEffect, useRef, useState } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { ImagePlus, MapPin, MessageSquare, Navigation, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  ChatMessage,
  ChatRole,
  MAX_MESSAGE_LENGTH,
  canSendMessages,
  hidesEarlierChat,
  loadPhoto,
  sendMessage,
  sendPhoto,
  sendPhotoInFreeSlot,
  watchMessages,
} from '../lib/taskChat';
import { MAX_PHOTOS_PER_TASK, PHOTO_TEXT, locationLink, locationMessage, nextPhotoSlot, shrinkPhoto } from '../lib/chatAttachments';
import { getDevicePosition, LocationError } from '../lib/deviceLocation';
import { toGpsPoint, type GpsPoint } from '../lib/gpsPoint';

const ROLE_LABEL = { client: 'Client', provider: 'Provider', admin: 'Task Molly' } as const;

function formatTime(d: Date | null) {
  if (!d) return 'Sending…';
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return sameDay ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

/** A photo in the thread. Tap it to see it full screen. */
function ChatPhoto({ requestId, slot }: { requestId: string; slot: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let stale = false;
    loadPhoto(requestId, slot)
      .then((data) => !stale && setSrc(data))
      .catch((err) => {
        console.error('Could not load the photo:', err);
        if (!stale) setFailed(true);
      });
    return () => { stale = true; };
  }, [requestId, slot]);

  if (!src) {
    return (
      <div className="w-48 h-36 rounded-xl bg-black/10 flex items-center justify-center text-[11px] opacity-70">
        {failed ? 'Photo could not be loaded' : 'Loading photo…'}
      </div>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Open photo" className="block cursor-pointer">
        <img src={src} alt="Sent in chat" className="w-48 h-36 object-cover rounded-xl" />
      </button>
      {open && (
        <div role="dialog" aria-label="Photo" onClick={() => setOpen(false)} className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center p-3 cursor-pointer">
          <img src={src} alt="Sent in chat" className="max-w-full max-h-full object-contain" />
          <button type="button" aria-label="Close photo" className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white">
            <X size={20} />
          </button>
        </div>
      )}
    </>
  );
}

type ChatRequest = { id: string; status?: string; acceptedAt?: Timestamp | null; rejectedProviderIds?: string[] };

/** What was picked but not sent yet. */
type Attachment = { kind: 'photo'; data: string } | { kind: 'location'; point: GpsPoint };

/**
 * The message thread of one task.
 * - `me` set: the client or provider, who can send while the task is active.
 * - `me` unset: read-only (the admin view), showing who sent each message.
 */
export function ChatThread({
  request,
  me,
  className = '',
}: {
  request: ChatRequest;
  me?: { uid: string; role: ChatRole; name: string };
  className?: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [preparing, setPreparing] = useState<'photo' | 'location' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const onlyMine = hidesEarlierChat(request, me?.role);
  const since = onlyMine ? request.acceptedAt ?? null : null;

  useEffect(() => {
    setLoading(true);
    if (onlyMine && !since) return; // Just accepted: the time is there once the acceptance is saved.
    return watchMessages(
      request.id,
      since,
      (list) => {
        setMessages(list);
        setError(null);
        setLoading(false);
      },
      (err) => {
        console.error('Could not load messages:', err);
        setError(
          (err as { code?: string }).code === 'permission-denied'
            ? 'Messages can’t be shown yet: the database rules that allow chat haven’t been published.'
            : 'Could not load messages. Check your connection.',
        );
        setLoading(false);
      },
    );
  }, [request.id, onlyMine, since?.toMillis()]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const open = canSendMessages(request);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPreparing('photo');
    try {
      setAttachment({ kind: 'photo', data: await shrinkPhoto(file) });
    } catch (err) {
      console.error('Could not prepare the photo:', err);
      toast.error('That picture can’t be used. Please try a JPG or PNG photo.');
    } finally {
      setPreparing(null);
    }
  }

  async function pickLocation() {
    setPreparing('location');
    try {
      const point = toGpsPoint(await getDevicePosition());
      if (point) setAttachment({ kind: 'location', point });
      else toast.error('Your location isn’t exact enough to share. Turn on GPS, or step outside, and try again.');
    } catch (err) {
      toast.error(
        err instanceof LocationError && err.problem === 'blocked'
          ? 'Location is blocked for this site. Allow it in your browser settings and try again.'
          : 'We couldn’t find your location. Check that location is on, then try again.',
      );
    } finally {
      setPreparing(null);
    }
  }

  async function send() {
    if (!me || (!text.trim() && !attachment) || sending) return;
    setSending(true);
    try {
      if (attachment?.kind === 'photo') {
        const slot = nextPhotoSlot(messages);
        const sent = slot && (onlyMine
          ? await sendPhotoInFreeSlot(request.id, me, { slot, data: attachment.data }, text)
          : await sendPhoto(request.id, me, { slot, data: attachment.data }, text).then(() => true));
        if (!sent) {
          toast.error(`This chat already has ${MAX_PHOTOS_PER_TASK} photos, which is the most a task can have.`);
          return;
        }
      } else {
        if (attachment) {
          await sendMessage(request.id, me, locationMessage(attachment.point));
          setAttachment(null); // Sent: if the words below fail, don't send the location twice.
        }
        await sendMessage(request.id, me, text);
      }
      setAttachment(null);
      setText('');
    } catch (err) {
      console.error('Could not send message:', err);
      toast.error(attachment?.kind === 'photo' ? 'Photo not sent. Please try again.' : 'Message not sent. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={`flex flex-col min-h-0 ${className}`}>
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 py-2">
        {loading ? (
          <p className="py-8 text-center text-xs text-rich-black/40">Loading messages…</p>
        ) : error ? (
          <p className="py-6 px-3 text-center text-xs text-red-600">{error}</p>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-xs text-rich-black/45">
            {me ? 'No messages yet. Say hello, or share gate directions and special instructions.' : 'No messages between the client and provider yet.'}
          </p>
        ) : (
          messages.map((m) => {
            const mine = me ? m.senderId === me.uid : m.senderRole === 'client';
            const mapLink = locationLink(m.text);
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-snug ${
                    mine ? 'bg-rich-black text-white rounded-br-md' : 'bg-primary-bg text-rich-black border border-warm-gray/60 rounded-bl-md'
                  }`}
                >
                  {(!me || !mine) && (
                    <p className={`text-[10px] font-bold mb-0.5 ${mine ? 'text-white/60' : 'text-accent-gold'}`}>
                      {m.senderName} · {ROLE_LABEL[m.senderRole]}
                    </p>
                  )}
                  {m.photo && <ChatPhoto requestId={request.id} slot={m.photo} />}
                  {mapLink ? (
                    <a href={mapLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 font-bold py-0.5">
                      <MapPin size={16} className="text-accent-gold shrink-0" />
                      <span>
                        {mine && me ? 'Your location' : `${m.senderName}’s location`}
                        <span className="flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2 opacity-80">
                          <Navigation size={11} /> Open in Google Maps
                        </span>
                      </span>
                    </a>
                  ) : (
                    !(m.photo && m.text === PHOTO_TEXT) && <p className={`whitespace-pre-wrap break-words ${m.photo ? 'mt-1.5 max-w-48' : ''}`}>{m.text}</p>
                  )}
                  <p className={`text-[10px] mt-1 text-right ${mine ? 'text-white/50' : 'text-rich-black/40'}`}>{formatTime(m.timestamp)}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {me &&
        (open ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="pt-3 border-t border-warm-gray/60"
          >
            {(attachment || preparing) && (
              <div data-testid="chat-attachment" className="mb-2 flex items-center gap-3 p-2 rounded-xl bg-primary-bg border border-warm-gray/60 text-xs text-rich-black">
                {attachment?.kind === 'photo' && <img src={attachment.data} alt="To send" className="w-12 h-12 object-cover rounded-lg" />}
                {attachment?.kind === 'location' && <MapPin size={18} className="text-accent-gold shrink-0 ml-1" />}
                <span className="flex-1 min-w-0 font-semibold">
                  {preparing === 'photo' ? 'Preparing your photo…'
                    : preparing === 'location' ? 'Finding your location…'
                      : attachment?.kind === 'photo' ? 'Photo ready. Tap send.' : 'Your exact location is ready to share. Tap send.'}
                </span>
                {attachment && !preparing && (
                  <button type="button" onClick={() => setAttachment(null)} disabled={sending} aria-label="Remove attachment" className="p-1.5 rounded-lg hover:bg-white cursor-pointer">
                    <X size={15} />
                  </button>
                )}
              </div>
            )}
            <div className="flex items-end gap-1.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                void pickPhoto(e.target.files?.[0]);
                e.target.value = ''; // So the same photo can be picked again.
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={!!preparing || sending} aria-label="Send a photo" title="Send a photo" className="shrink-0 p-2.5 rounded-xl text-rich-black/60 hover:text-accent-gold hover:bg-primary-bg disabled:opacity-40 cursor-pointer">
              <ImagePlus size={18} />
            </button>
            <button type="button" onClick={() => void pickLocation()} disabled={!!preparing || sending} aria-label="Share my current location" title="Share my current location" className="shrink-0 p-2.5 rounded-xl text-rich-black/60 hover:text-accent-gold hover:bg-primary-bg disabled:opacity-40 cursor-pointer">
              <MapPin size={18} />
            </button>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              maxLength={MAX_MESSAGE_LENGTH}
              rows={1}
              placeholder="Type a message…"
              aria-label="Message"
              className="flex-1 min-w-0 resize-none bg-primary-bg border border-warm-gray rounded-xl px-3 py-2.5 text-sm max-h-28 focus:outline-none focus:border-accent-gold"
            />
            <button
              type="submit"
              disabled={(!text.trim() && !attachment) || !!preparing || sending}
              aria-label="Send"
              className="shrink-0 p-3 rounded-xl bg-rich-black text-accent-gold disabled:opacity-40"
            >
              <Send size={16} />
            </button>
            </div>
          </form>
        ) : (
          <p className="pt-3 border-t border-warm-gray/60 text-center text-[11px] text-rich-black/45">
            This task is closed, so new messages can’t be sent.
          </p>
        ))}
    </div>
  );
}

/** Pop-up chat for the client or provider of a task. */
export function TaskChatModal({
  request,
  me,
  otherName,
  onClose,
}: {
  request: ChatRequest & { serviceType?: string };
  me: { uid: string; role: ChatRole; name: string };
  otherName: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Messages with ${otherName}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md h-[85dvh] sm:h-[70dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col p-4"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-warm-gray/60">
          <div className="min-w-0">
            <p className="text-sm font-bold text-rich-black flex items-center gap-2">
              <MessageSquare size={15} className="text-accent-gold" /> {otherName}
            </p>
            <p className="text-[11px] text-rich-black/50 truncate">{request.serviceType || 'Service request'}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-primary-bg">
            <X size={18} />
          </button>
        </div>
        <ChatThread request={request} me={me} className="flex-1" />
      </div>
    </div>
  );
}
