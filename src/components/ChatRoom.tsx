import { useTyping } from '../hooks/useTyping';
import { LivingWorld } from './LivingWorld';
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { useSocket } from '../hooks/useSocket';
import { getDateKey, formatDateForDisplay } from '../utils/timeFormatter';
import { MessageBubble } from './MessageBubble';
import { VoiceRecorder } from './VoiceRecorder';
import { Send, Users, Wifi, WifiOff, Mic } from 'lucide-react';
import type { Message } from '../types/index'
import { mergeMessages } from '../utils/messages';
import { get_messages } from '../services/messageService';
import { MAX_MESSAGE_LENGTH, MESSAGE_COOLDOWN } from '../constants';

const SOCKET_SERVER_URL = import.meta.env.VITE_SOCKET_URL;

const HEADER_HEIGHT = 64;
const FOOTER_HEIGHT = 80;

export const ChatRoom = () => {
  const [inputMessage, setInputMessage] = useState('');
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [historicalMessages, setHistoricalMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const { messages: socketMessages, sendMessage, sendVoiceMessage, onlineUsers, connected, socket, typingCount, presence, syncError } = useSocket(SOCKET_SERVER_URL);
  const { activity, stop } = useTyping(socket, connected);
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isInitialLoadRef = useRef(true);
  const nearBottom=useRef(true), fetching=useRef(false), sending=useRef(false);
  const anchor=useRef<{id:string;top:number}|null>(null);
  const [isSending,setIsSending]=useState(false);
  const lastMessageTimeRef = useRef<number>(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  useEffect(()=>{const viewport=window.visualViewport;const resize=()=>document.documentElement.style.setProperty('--visual-height', (viewport?.height??window.innerHeight)+'px');resize();viewport?.addEventListener('resize',resize);window.addEventListener('resize',resize);return()=>{viewport?.removeEventListener('resize',resize);window.removeEventListener('resize',resize);document.documentElement.style.removeProperty('--visual-height');};},[]);
  useEffect(()=>{
    const controller=new AbortController();
    get_messages(undefined,controller.signal).then(page=>{setHistoricalMessages(page);setHasMore(page.length===50);}).catch(()=>{if(!controller.signal.aborted)setError('Failed to load messages. Please refresh.');}).finally(()=>{if(!controller.signal.aborted)setIsLoading(false);});
    return()=>controller.abort();
  },[]);
  const uniqueMessages=React.useMemo(()=>mergeMessages(historicalMessages,socketMessages),[historicalMessages,socketMessages]);
  const messageMap=React.useMemo(()=>new Map(uniqueMessages.map(m=>[m.id,m])),[uniqueMessages]);
  const handleScroll=async()=>{
    const el=scrollContainerRef.current;if(!el)return;
    nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<120;
    setShowScrollToBottom(!nearBottom.current);
    if(el.scrollTop>24||fetching.current||isLoading||!hasMore||!uniqueMessages.length)return;
    fetching.current=true;
    const first=uniqueMessages[0];
    try{const page=await get_messages(first);setHasMore(page.length===50);if(page.length){const node=document.getElementById('msg-'+first.id);if(node)anchor.current={id:first.id,top:node.getBoundingClientRect().top};setHistoricalMessages(prev=>mergeMessages(page,prev));}else anchor.current=null;}
    catch{anchor.current=null;setError('Could not load older messages. Scroll up to retry.');}
    finally{fetching.current=false;}
  };
  useLayoutEffect(()=>{
    const el=scrollContainerRef.current;if(!el||isLoading)return;
    if(anchor.current){const node=document.getElementById('msg-'+anchor.current.id);if(node)el.scrollTop+=node.getBoundingClientRect().top-anchor.current.top;anchor.current=null;return;}
    if(isInitialLoadRef.current||nearBottom.current){el.scrollTop=el.scrollHeight;isInitialLoadRef.current=false;}
  },[uniqueMessages,isLoading]);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputMessage.trim() || sending.current) return;

    if (inputMessage.length > MAX_MESSAGE_LENGTH) {
      setValidationError(`Message exceeds ${MAX_MESSAGE_LENGTH} characters`);
      return;
    }

    const now = Date.now();
    if (now - lastMessageTimeRef.current < MESSAGE_COOLDOWN) {
      setValidationError(`Please wait ${MESSAGE_COOLDOWN / 1000}s before sending another message`);
      return;
    }

    sending.current=true;setIsSending(true);stop();
    const result = await sendMessage(inputMessage, replyTarget?.id);
    sending.current=false;setIsSending(false);
    if (!result.success) { setValidationError(result.error || "Ayyo, message not sent."); return; }
    stop();
    nearBottom.current=true;
    setInputMessage('');
    setReplyTarget(null);
    setValidationError(null);
    lastMessageTimeRef.current = now;
  };

  // Handle voice message
  const handleVoiceMessage = async (voiceUrl: string, duration: number, size: number, replyTo?: string, cloudinaryPublicId?: string) => {
    const result = await sendVoiceMessage(voiceUrl, duration, size, replyTo, cloudinaryPublicId);
    if (!result.success) {
      setValidationError(result.error || 'Failed to send voice message');
      throw new Error(result.error || 'Failed to send voice message');
    } else {
      setReplyTarget(null);
      setValidationError(null);
      lastMessageTimeRef.current = Date.now();
    }
  };

  // Toggle voice recording mode
  const toggleVoiceRecording = () => {
    stop();
    setIsVoiceRecording(!isVoiceRecording);
  };

  // Cancel voice recording
  const cancelVoiceRecording = () => {
    setIsVoiceRecording(false);
  };

  // Group messages by date for floating date bubbles
  const getDateSeparator = (currentMsg: Message, prevMsg: Message | undefined): string | null => {
    if (!prevMsg) {
      // First message ever - always show date
      return formatDateForDisplay(currentMsg.createdAt);
    }

    const currentDateKey = getDateKey(currentMsg.createdAt);
    const prevDateKey = getDateKey(prevMsg.createdAt);

    // If dates are different, show date bubble
    if (currentDateKey !== prevDateKey) {
      return formatDateForDisplay(currentMsg.createdAt);
    }

    return null;
  };

  // Scroll to and highlight a specific message
  const scrollToMessage = useCallback((messageId: string) => {
    const container = scrollContainerRef.current;
    const el = document.getElementById(`msg-${messageId}`);
    if (!el || !container) return;

    // Calculate the element's position relative to the scroll container
    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const relativeTop = elRect.top - containerRect.top + container.scrollTop;

    // Scroll so the message sits comfortably in the middle of the viewport
    const offset = relativeTop - container.clientHeight / 2 + elRect.height / 2;
    container.scrollTo({ top: offset, behavior: 'smooth' });

    // Trigger highlight flash after a short delay to let scroll settle
    setTimeout(() => {
      (el as HTMLElement & { __triggerHighlight?: () => void }).__triggerHighlight?.();
    }, 350);
  }, []);

  return (
    <LivingWorld recording={isVoiceRecording} connected={connected} typingCount={typingCount} presence={presence} messageCount={socketMessages.length} prompt={setInputMessage}>
    <div
      className="living-chat relative w-full overflow-hidden"
      style={{
        // Respect device safe areas on phones with notches
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
        boxSizing: 'border-box',
      }}
    >
      {/* Fixed Header */}
      <header
        className="backdrop-blur-xl bg-gray-900/70 border-b border-gray-700/50 shadow-2xl fixed top-0 left-0 right-0 z-50"
        style={{ height: `${HEADER_HEIGHT}px`, display: 'flex', alignItems: 'center' }}
      >
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 box-border">
          <div className="flex items-center justify-between min-w-0">
            {/* Left spacer for balance */}
            <div className="w-20 sm:w-24 flex-shrink-0">
              <div className="flex items-center gap-2">
                <Users className="w-3 h-3 text-gray-400" />
                <p className="text-xs text-gray-400 sm:inline truncate">{onlineUsers} lurking</p>
              </div>
            </div>

            {/* Centered Title */}
            <div className="flex-1 text-center min-w-0 px-2">
              <h1 className="text-lg sm:text-2xl font-semibold text-white tracking-tight truncate chilanka-regular">
                കരക്കമ്പി.
              </h1>
            </div>

            {/* Connection Status */}
            <div className="w-20 sm:w-24 flex justify-end flex-shrink-0">
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-xl transition-all ${connected
                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                }`}>
                {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                <span className="text-xs font-medium hidden sm:inline truncate">
                  {connected ? 'Live' : 'Offline'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Scrollable messages area.
          We set an explicit height calc to fill the area between the fixed header and footer.
          This avoids any extra vertical scrolling when there are no messages. */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="living-feed w-full overflow-y-auto overflow-x-hidden"
        style={{
          // height = viewport - header - footer
          height: `calc(100vh - ${HEADER_HEIGHT}px - ${15}px)`,
          paddingTop: `${HEADER_HEIGHT}px`, // push content below header visually (so inner content can be centered in its own container)
          boxSizing: 'border-box',
        }}
      >
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-3 box-border min-w-0">
          {/* Loading State */}
          {isLoading && (
            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-700/40 backdrop-blur-xl text-gray-400 text-sm border border-gray-600/40">
                <div className="w-2 h-2 rounded-full bg-gray-400 animate-pulse" />
                Loading messages...
              </div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-red-500/20 backdrop-blur-xl text-red-400 text-sm border border-red-500/30">
                {error}
              </div>
            </div>
          )}

          {/* Connection Status */}
          {!connected && !isLoading && (
            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-yellow-500/20 backdrop-blur-xl text-yellow-400 text-sm border border-yellow-500/30">
                <div className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
                Ayyo, kambi potti! Reconnecting...
              </div>
            </div>
          )}

          {syncError && <p role="status" className="text-center text-xs">Some recent messages could not be synchronized. Refresh to reload.</p>}
          {/* Messages */}
          {!isLoading && uniqueMessages.length === 0 && (
            <div className="text-center text-sm text-gray-400 py-8">
              Ellarum evide poyi? Say something!
            </div>
          )}
          {!isLoading && uniqueMessages.map((msg, index) => {
            const prevMsg = index > 0 ? uniqueMessages[index - 1] : undefined;
            const dateSeparator = getDateSeparator(msg, prevMsg);

            // Get replied message from the map
            const repliedMessage = msg.replyTo ? messageMap.get(msg.replyTo) : null;

            return (
              <React.Fragment key={msg.id}>
                {dateSeparator && (
                  <div className="flex justify-center my-4">
                    <div className="living-date px-3 py-1 rounded-full bg-gray-700/60 backdrop-blur-xl text-xs text-gray-300 border border-gray-600/40 shadow-lg">
                      {dateSeparator}
                    </div>
                  </div>
                )}
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onReply={setReplyTarget}
                  repliedMessage={repliedMessage}
                  scrollToMessage={scrollToMessage}
                />
              </React.Fragment>
            );
          })}
          
        </div>
        {showScrollToBottom && (
          <button
            onClick={() => {
              const container = scrollContainerRef.current;
              if (container) {
                container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
              }
            }}
            className="
              fixed 
              bottom-[100px] 
              right-4 
              z-50
              flex 
              items-center 
              justify-center 
              w-10 
              h-10 
              rounded-full 
              bg-blue-600 
              text-white 
              shadow-lg 
              active:scale-95 
              transition-transform
            "
            aria-label="Scroll to bottom"
          >
            <svg
              xmlns='http://www.w3.org/2000/svg'
              fill='none'
              viewBox='0 0 24 24'
              strokeWidth='2'
              stroke='currentColor'
              className='w-5 h-5'
            >
              <path strokeLinecap='round' strokeLinejoin='round' d='M19 9l-7 7-7-7' />
            </svg>
          </button>
        )}

      </div>

      {/* Fixed Footer / Input area */}
      <footer
        className="backdrop-blur-xl bg-gray-900/70 border-t border-gray-700/50 shadow-2xl fixed left-0 right-0 bottom-0 z-50"
        style={{
          // Dynamic height: expands when there's a reply target
          height: replyTarget ? 'auto' : `${FOOTER_HEIGHT}px`,
          minHeight: `${FOOTER_HEIGHT}px`,
          display: 'flex',
          alignItems: 'flex-start',
          boxSizing: 'border-box',
          paddingTop: '12px',
          paddingLeft: 'env(safe-area-inset-left)',
          paddingRight: 'env(safe-area-inset-right)',
          paddingBottom: '12px',
        }}
      >
        <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 box-border">
          {/* Reply Preview Section */}
          <div
            className={`overflow-hidden transition-all duration-300 ease-out ${replyTarget ? 'max-h-20 opacity-100 mb-2' : 'max-h-0 opacity-0'
              }`}
          >
            {replyTarget && (
              <div className="flex items-start gap-3 px-4 py-3 bg-gradient-to-r from-gray-800/95 to-gray-800/80 backdrop-blur-xl rounded-xl border border-blue-500/30 shadow-lg shadow-blue-500/10 animate-fadeIn">
                {/* Reply Indicator Bar */}
                <div className="flex flex-col items-center gap-1 pt-0.5">
                  <div className="w-0.5 h-full min-h-[20px] bg-gradient-to-b from-blue-500 to-blue-400 rounded-full" />
                </div>

                {/* Reply Icon */}
                <div className="flex-shrink-0 mt-0.5">
                  <svg
                    className="w-4 h-4 text-blue-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3"
                    />
                  </svg>
                </div>

                {/* Reply Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-blue-400 font-medium mb-0.5">
                    Replying to
                  </p>
                  {replyTarget.voiceUrl ? (
                    <p className="text-sm text-gray-300 flex items-center gap-1.5">
                      <svg className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                      </svg>
                      <span className="italic text-gray-400">Voice message</span>
                    </p>
                  ) : (
                    <p className="text-sm text-gray-300 truncate">
                      {replyTarget.text || '(empty message)'}
                    </p>
                  )}
                </div>

                {/* Cancel Reply Button */}
                <button
                  onClick={() => setReplyTarget(null)}
                  className="flex-shrink-0 p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700/50 transition-all active:scale-90"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Input Field or Voice Recorder */}
          {!isVoiceRecording ? (
            <form onSubmit={handleSubmit} className="flex gap-2 sm:gap-3 items-center min-w-0">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => {
                  setInputMessage(e.target.value);
                  activity(e.target.value.trim().length > 0);
                  if (validationError) setValidationError(null);
                }}
                onBlur={stop}
                readOnly={isSending}
                placeholder="Enthengilum para..."
                disabled={!connected || isLoading || isSending}
                className={`flex-1 min-w-0 px-4 py-2.5 bg-gray-800/90 backdrop-blur-xl text-gray-100 placeholder-gray-500 rounded-2xl border focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-transparent transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg text-[15px] ${inputMessage.length > MAX_MESSAGE_LENGTH ? 'border-red-500/50' : 'border-gray-700/50'
                  }`}
                autoComplete="off"
              />

              {/* Microphone Button */}
              <button
                type="button"
                onClick={toggleVoiceRecording}
                disabled={!connected || isLoading}
                className="flex items-center justify-center w-10 h-10 rounded-full bg-gray-600 hover:bg-gray-500 text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Mic className="w-4 h-4" />
              </button>

              <button
                type="submit"
                disabled={!connected || !inputMessage.trim() || isLoading || isSending}
                className="flex items-center justify-center gap-2 font-medium flex-shrink-0 px-3 sm:px-6 py-3 bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-2xl hover:from-blue-500 hover:to-blue-600 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-500/20 disabled:shadow-none"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline text-sm">Send</span>
              </button>
            </form>
          ) : (
            /* Voice Recorder */
            <VoiceRecorder
              onVoiceMessage={handleVoiceMessage}
              replyTo={replyTarget?.id || undefined}
              onCancel={cancelVoiceRecording}
            />
          )}

          {/* Validation Feedback */}
          {validationError && (
            <p className="mt-2 text-sm text-red-400 flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
              {validationError}
            </p>
          )}
        </div>
      </footer>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeIn { animation: fadeIn 0.3s ease-out; }

        @keyframes msgHighlight {
          0%   { background-color: transparent; }
          20%  { background-color: rgba(59, 130, 246, 0.18); }
          60%  { background-color: rgba(59, 130, 246, 0.12); }
          100% { background-color: transparent; }
        }
        .msg-highlight {
          border-radius: 8px;
          animation: msgHighlight 1.4s ease-out forwards;
        }

        /* Prevent horizontal overflow from long words/children */
        html, body, #root { overflow-x: hidden; }

        /* Small helper to allow truncation inside flex containers */
        .min-w-0 { min-width: 0; }

        /* Custom scrollbar for dark theme */
        ::-webkit-scrollbar { width: 8px; }
        ::-webkit-scrollbar-track { background: rgba(17, 24, 39, 0.3); }
        ::-webkit-scrollbar-thumb { background: rgba(75, 85, 99, 0.5); border-radius: 4px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(107, 114, 128, 0.7); }
      `}</style>
    </div >
    </LivingWorld>
  );
};
