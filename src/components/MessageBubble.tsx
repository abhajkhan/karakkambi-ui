import { memo, useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { Message } from '../types';
import { formatTimeOnly } from '../utils/timeFormatter';
import { Play, Pause, Volume2 } from 'lucide-react';
import { audioManager } from '../utils/audioManager';
import './MessageBubble.css';

interface Props {
  message: Message;
  onReply: (message: Message) => void;
  repliedMessage?: Message | null;
  scrollToMessage?: (messageId: string) => void;
}

// --- Swipe constants ---
const SWIPE_MAX_PX = 100;          // maximum visual displacement
const SWIPE_TRIGGER_RATIO = 0.30;  // must drag ≥30% of max to trigger reply
const DIRECTION_LOCK_PX = 10;      // dead-zone before committing to horizontal/vertical
const SPRING_BACK_MS = 250;        // snap-back transition duration
const LONG_PRESS_MS = 500;

export const MessageBubble = memo(function MessageBubble({ message, onReply, repliedMessage, scrollToMessage }: Props) {
  // --- Audio state ---
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(message.voiceDuration ?? 0);
  const [isImageExpanded, setIsImageExpanded] = useState(false);
  const [copyToast, setCopyToast] = useState('');
  const audioRef = useRef<HTMLAudioElement>(null);

  // --- Swipe refs (no re-renders during gesture) ---
  const bubbleRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const replyIndicatorRef = useRef<HTMLDivElement>(null);

  const pointerId = useRef<number | null>(null);
  const startX = useRef(0);
  const startY = useRef(0);
  const locked = useRef<'none' | 'horizontal' | 'vertical'>('none');
  const rafId = useRef(0);
  const currentDeltaX = useRef(0);
  const didTrigger = useRef(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOrigin = useRef({ x: 0, y: 0 });

  const cancelLongPress = useCallback(() => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  }, []);

  const copyMessageText = useCallback(async () => {
    const text = message.text?.trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('Clipboard copy failed');
      }
      setCopyToast('Message copied to clipboard');
    } catch {
      setCopyToast('Could not copy message');
    }
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setCopyToast(''), 1800);
  }, [message.text]);

  // Flash highlight when this message is scrolled to
  const highlightTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const triggerHighlight = useCallback(() => {
    const el = bubbleRef.current;
    if (!el) return;
    el.classList.remove('msg-highlight');
    // Force reflow so re-adding the class restarts the animation
    void el.offsetHeight;
    el.classList.add('msg-highlight');
    if(highlightTimer.current)clearTimeout(highlightTimer.current);
    highlightTimer.current=setTimeout(() => el.classList.remove('msg-highlight'), 1400);
  }, []);

  // Expose triggerHighlight via a data attribute on the DOM element so the
  // parent can call it by looking up the element by id
  useEffect(() => {
    const el = document.getElementById(`msg-${message.id}`);
    if (el) {
      (el as HTMLElement & { __triggerHighlight?: () => void }).__triggerHighlight = triggerHighlight;
    }
    return()=>{if(el)delete (el as HTMLElement & {__triggerHighlight?:()=>void}).__triggerHighlight;if(highlightTimer.current)clearTimeout(highlightTimer.current);if(toastTimer.current)clearTimeout(toastTimer.current);cancelLongPress();cancelAnimationFrame(rafId.current);};
  }, [message.id,triggerHighlight,cancelLongPress]);

  // ---------- Audio playback ----------
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !message.voiceUrl) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(audio.duration);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      audioManager.release(audio);
    };

    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('loadedmetadata', updateDuration);
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
      audioManager.release(audio);
    };
  }, [message.voiceUrl]);

  useEffect(() => {
    if (!isImageExpanded) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsImageExpanded(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isImageExpanded]);

  const togglePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      audioManager.release(audio);
    } else {
      // Stop any other playing audio first
      audioManager.requestPlay(audio, () => {
        // Called if this audio is pre-empted by another
        audio.pause();
        audio.currentTime = 0;
        setIsPlaying(false);
      });
      try {
        setIsPlaying(true);
        await audio.play();
      } catch (err) {
        // Browser rejected playback (autoplay policy, element unmounted, etc.)
        console.warn('Audio playback failed:', err);
        setIsPlaying(false);
        audioManager.release(audio);
      }
    }
  };

  const formatAudioTime = (time: number): string => {
    if (!Number.isFinite(time)) return '0:00';
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // ---------- Swipe-to-reply via Pointer Events ----------

  /** Apply visual transform on each frame. Runs off-main-thread via rAF. */
  const applySwipeTransform = useCallback((dx: number, transition: string) => {
    const inner = innerRef.current;
    const indicator = replyIndicatorRef.current;
    if (!inner) return;

    const clamped = Math.max(0, Math.min(dx, SWIPE_MAX_PX));
    const progress = clamped / SWIPE_MAX_PX; // 0..1

    inner.style.transform = `translateX(${clamped}px)`;
    inner.style.transition = transition;
    inner.style.opacity = `${Math.max(1 - progress * 0.3, 0.7)}`;

    if (indicator) {
      indicator.style.opacity = `${Math.min(progress * 1.5, 1)}`;
      indicator.style.transition = transition;
    }
  }, []);

  /** Reset swipe visual to resting state */
  const resetSwipe = useCallback(() => {
    applySwipeTransform(0, `transform ${SPRING_BACK_MS}ms ease-out, opacity ${SPRING_BACK_MS}ms ease-out`);
    currentDeltaX.current = 0;
    locked.current = 'none';
    didTrigger.current = false;
  }, [applySwipeTransform]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    // Only track primary pointer (left mouse / single finger)
    if (!e.isPrimary || (e.target instanceof Element && e.target.closest('button,a,input'))) return;

    pointerId.current = e.pointerId;
    startX.current = e.clientX;
    startY.current = e.clientY;
    locked.current = 'none';
    didTrigger.current = false;
    currentDeltaX.current = 0;
    pressOrigin.current = { x: e.clientX, y: e.clientY };
    cancelLongPress();
    if (message.text?.trim()) pressTimer.current = setTimeout(() => { void copyMessageText(); }, LONG_PRESS_MS);

    // Capture the pointer so we receive move/up even if finger moves off element
    e.currentTarget.setPointerCapture(e.pointerId);
  }, [cancelLongPress,copyMessageText,message.text]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (pointerId.current === null || e.pointerId !== pointerId.current) return;

    const dx = e.clientX - startX.current;
    const dy = e.clientY - startY.current;
    if (Math.hypot(e.clientX - pressOrigin.current.x, e.clientY - pressOrigin.current.y) > DIRECTION_LOCK_PX) cancelLongPress();

    // Direction locking
    if (locked.current === 'none') {
      if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX) {
        return; // still in dead zone
      }
      locked.current = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
    }

    // If vertical, bail — let native scroll handle it
    if (locked.current === 'vertical') return;

    // Horizontal swipe: only track rightward
    const rightDelta = Math.max(0, dx);
    currentDeltaX.current = rightDelta;

    cancelAnimationFrame(rafId.current);
    rafId.current = requestAnimationFrame(() => {
      applySwipeTransform(rightDelta, 'none');
    });
  }, [applySwipeTransform,cancelLongPress]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    if (pointerId.current === null || e.pointerId !== pointerId.current) return;
    cancelLongPress();

    cancelAnimationFrame(rafId.current);

    // Check if swipe exceeded trigger threshold
    const progress = currentDeltaX.current / SWIPE_MAX_PX;
    if (locked.current === 'horizontal' && progress >= SWIPE_TRIGGER_RATIO && !didTrigger.current) {
      didTrigger.current = true;
      onReply(message);
    }

    // Snap back
    resetSwipe();
    pointerId.current = null;
  }, [message, onReply, resetSwipe,cancelLongPress]);

  const onPointerCancel = useCallback((e: React.PointerEvent) => {
    if (pointerId.current === null || e.pointerId !== pointerId.current) return;
    cancelLongPress();
    cancelAnimationFrame(rafId.current);
    resetSwipe();
    pointerId.current = null;
  }, [resetSwipe,cancelLongPress]);

  return (
    <div
      className="relative group"
      id={`msg-${message.id}`}
      ref={bubbleRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      style={{
        touchAction: 'pan-y',  // allow vertical scroll, we handle horizontal ourselves
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      {/* Reply indicator that appears behind the bubble */}
      <div
        ref={replyIndicatorRef}
        className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center gap-2"
        style={{
          opacity: 0,
          pointerEvents: 'none'
        }}
      >
        <div className="px-3 py-1.5 rounded-full bg-blue-600 text-white text-xs font-medium shadow-lg">
          Reply
        </div>
      </div>

      <div
        ref={innerRef}
        className="flex justify-start mb-2 animate-fadeIn"
        style={{
          transform: 'translateX(0)',

        }}
      >
        <div
          className="chat-bubble"
        >

          {/* Flex container that wraps. 
          Items-end keeps the time aligned with the bottom of the last line.
      */}
          <div className="flex flex-wrap items-end gap-x-4">

            {/* Message Content: text or voice */}
            <div className="text-[14px] leading-relaxed break-words flex-grow min-w-0">
              {repliedMessage && (
                <button
                  onClick={() => scrollToMessage?.(repliedMessage.id)}
                  className="w-full text-left text-xs text-gray-400 border-l-2 border-blue-500 pl-2 mb-1 flex items-center gap-1.5 hover:text-gray-200 hover:border-blue-400 transition-colors cursor-pointer rounded-sm"
                  title="Jump to message"
                >
                  {repliedMessage.voiceUrl ? (
                    <>
                      <svg className="w-3 h-3 text-gray-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                      </svg>
                      <span className="italic">Voice message</span>
                    </>
                  ) : (
                    <span className="truncate">{repliedMessage.text || (repliedMessage.imageUrl ? 'Image' : 'Earlier message')}</span>
                  )}
                </button>
              )}
              {message.replyTo && !repliedMessage && (
                <div className="text-xs text-gray-400 border-l-2 border-blue-500 pl-2 mb-1">
                  Earlier message not loaded
                </div>
              )}

              {/* Voice Message Player */}
              {message.voiceUrl ? (
                <div className="flex items-center gap-3 bg-gray-700/50 rounded-lg p-3">
                  {/* Hidden audio element */}
                  <audio
                    ref={audioRef}
                    src={message.voiceUrl}
                    preload="none"
                  />

                  {/* Play/Pause Button */}
                  <button
                    aria-label={isPlaying?'Pause voice message':'Play voice message'}
                    onClick={togglePlayPause}
                    className="flex items-center justify-center w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                  </button>

                  {/* Voice Icon and Duration */}
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-gray-400" />
                    <span className="text-xs text-gray-300">
                      {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="flex-1 h-1 bg-gray-600 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-100"
                      style={{
                        width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%'
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  {message.text && <span>{message.text}</span>}
                  {message.imageUrl && <button type="button" className="chat-image-button" aria-label="Enlarge image" onClick={() => setIsImageExpanded(true)}><img className="chat-image" src={message.imageUrl} alt="Image attachment" loading="lazy" /></button>}
                  {!message.text && !message.imageUrl && (message.stickerUrl ? 'Media attachment (not supported in this version)' : 'Voice attachment expired')}
                </>
              )}
            </div>

            {/* Timestamp: shows only time (e.g., "3:45 PM") */}
            <div className="mb-[-2px] ml-auto">
              <p className="text-[10px] text-gray-500 whitespace-nowrap">
                {formatTimeOnly(message.createdAt)}
              </p>
            </div>

          </div>
        </div>
      </div>
      {isImageExpanded && message.imageUrl && createPortal(
        <div className="chat-image-viewer" role="dialog" aria-modal="true" aria-label="Enlarged image" onClick={() => setIsImageExpanded(false)}>
          <button type="button" className="chat-image-viewer-close" aria-label="Close enlarged image" autoFocus onClick={() => setIsImageExpanded(false)}>×</button>
          <img src={message.imageUrl} alt="Enlarged image attachment" onClick={event => event.stopPropagation()} />
        </div>, document.body
      )}
      {copyToast && createPortal(
        <div className="message-copy-toast" role="status" aria-live="polite">{copyToast}</div>,
        document.body
      )}
    </div>
  );
});
