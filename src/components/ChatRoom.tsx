import { useTyping } from '../hooks/useTyping';
import { LivingWorld, OfflineMascot, TypingMascot } from './LivingWorld';
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { useSocket } from '../hooks/useSocket';
import { getDateKey, formatDateForDisplay } from '../utils/timeFormatter';
import { MessageBubble } from './MessageBubble';
import { VoiceRecorder } from './VoiceRecorder';
import { Send, Users, Wifi, WifiOff, Mic, ArrowDown, X, ImagePlus } from 'lucide-react';
import type { Message } from '../types/index'
import { mergeMessages } from '../utils/messages';
import { get_messages } from '../services/messageService';
import { MAX_MESSAGE_LENGTH, MESSAGE_COOLDOWN } from '../constants';
import {consumeShare, type SharedDraft} from '../services/shareInbox';
import { uploadImage, validateImageFile } from '../services/imageUploadService';
import './ChatRoom.css';

const SOCKET_SERVER_URL = import.meta.env.VITE_SOCKET_URL;


export const ChatRoom = () => {
  const [inputMessage, setInputMessage] = useState('');
  const inputMessageRef = useRef('');
  const suggestedDraft = useRef<string | null>(null);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [historicalMessages, setHistoricalMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [isAtHistoryTop, setIsAtHistoryTop] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const { messages: socketMessages, sendMessage, sendVoiceMessage, sendImageMessage, onlineUsers, connected, socket, typingCount, presence, syncError } = useSocket(SOCKET_SERVER_URL);
  const { activity, stop } = useTyping(socket, connected);
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isInitialLoadRef = useRef(true);
  const feedInnerRef = useRef<HTMLDivElement>(null);
  const positioning = useRef(false);
  const nearBottom=useRef(true), fetching=useRef(false), sending=useRef(false);
  const anchor=useRef<{id:string;top:number}|null>(null);
  const pullStartY=useRef<number|null>(null);
  const [isSending,setIsSending]=useState(false);
  const lastMessageTimeRef = useRef<number>(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [isImageUploading, setIsImageUploading] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [shared,setShared]=useState<SharedDraft|null>(null);
  useEffect(()=>{let active=true;void consumeShare().then(d=>{if(active&&d)setShared(d)}).catch(e=>{if(active)setValidationError(e instanceof Error?e.message:'Could not receive share')});return()=>{active=false};},[]);

  useEffect(()=>{
    const viewport=window.visualViewport;
    let frame=0,lastHeight=0;
    const apply=()=>{frame=0;const height=Math.round(viewport?.height??window.innerHeight);if(height>0&&height!==lastHeight){lastHeight=height;document.documentElement.style.setProperty('--visual-height',height+'px');}};
    const resize=()=>{if(!frame)frame=requestAnimationFrame(apply);};
    apply();viewport?.addEventListener('resize',resize);window.addEventListener('resize',resize);
    return()=>{cancelAnimationFrame(frame);viewport?.removeEventListener('resize',resize);window.removeEventListener('resize',resize);document.documentElement.style.removeProperty('--visual-height');};
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    get_messages(undefined,controller.signal).then(page=>{setHistoricalMessages(page);setHasMore(page.length===50);}).catch(()=>{if(!controller.signal.aborted)setError('Failed to load messages. Please refresh.');}).finally(()=>{if(!controller.signal.aborted)setIsLoading(false);});
    return()=>controller.abort();
  },[]);
  const uniqueMessages=React.useMemo(()=>mergeMessages(historicalMessages,socketMessages),[historicalMessages,socketMessages]);
  const messageMap=React.useMemo(()=>new Map(uniqueMessages.map(m=>[m.id,m])),[uniqueMessages]);
  const loadOlderMessages = async () => {
    if(fetching.current||isLoading||!hasMore||!uniqueMessages.length)return;
    fetching.current=true;
    setIsLoadingOlder(true);
    const first=uniqueMessages[0];
    try{const page=await get_messages(first);setError(null);setHasMore(page.length===50);if(page.length){const node=document.getElementById('msg-'+first.id);if(node)anchor.current={id:first.id,top:node.getBoundingClientRect().top};setHistoricalMessages(prev=>mergeMessages(page,prev));}else anchor.current=null;}
    catch{anchor.current=null;setError('Could not load older messages. Scroll up to retry.');}
    finally{fetching.current=false;setIsLoadingOlder(false);const el=scrollContainerRef.current;if(el)setIsAtHistoryTop(el.scrollTop<=24);}
  };
  const refreshLatestMessages = async () => {
    if(fetching.current||isLoading)return;
    fetching.current=true;
    setError(null);
    setIsLoading(true);
    try{const page=await get_messages();setHistoricalMessages(page);setHasMore(page.length===50);nearBottom.current=true;}
    catch{setError('Failed to load messages. Please refresh.');}
    finally{fetching.current=false;setIsLoading(false);}
  };
  const handleScroll=()=>{
    const el=scrollContainerRef.current;if(!el||!connected||isLoading||isInitialLoadRef.current||positioning.current)return;
    nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<120;
    const reachedTop=el.scrollTop<=24;
    setIsAtHistoryTop(reachedTop);
    setShowScrollToBottom(!nearBottom.current);
    if(connected&&reachedTop&&!nearBottom.current&&!fetching.current&&!isLoading&&hasMore&&uniqueMessages.length)void loadOlderMessages();
  };
  // Pull-to-retry is reserved for recovery, never normal history browsing.
  const canRetryHistory=Boolean(error?.startsWith('Failed to load messages')||syncError);
  const beginPullToRefresh=(event:React.TouchEvent<HTMLDivElement>)=>{
    pullStartY.current=!isLoading&&!fetching.current&&event.touches.length===1&&event.currentTarget.scrollTop<=0&&canRetryHistory?event.touches[0]?.clientY??null:null;
  };
  const finishPullToRefresh=(event:React.TouchEvent<HTMLDivElement>)=>{
    const startY=pullStartY.current;
    pullStartY.current=null;
    const endY=event.changedTouches[0]?.clientY;
    if(startY!==null&&endY!==undefined&&endY-startY>80&&canRetryHistory&&!isLoading&&!fetching.current)void refreshLatestMessages();
  };
  useLayoutEffect(()=>{
    const el=scrollContainerRef.current;
    if(!el||!connected||isLoading||!feedInnerRef.current)return;
    if(anchor.current){const node=document.getElementById('msg-'+anchor.current.id);if(node)el.scrollTop+=node.getBoundingClientRect().top-anchor.current.top;anchor.current=null;return;}
    if(isInitialLoadRef.current||nearBottom.current){
      positioning.current=true;
      nearBottom.current=true;
      el.scrollTop=el.scrollHeight;
      isInitialLoadRef.current=false;
      setShowScrollToBottom(false);
      setIsAtHistoryTop(el.scrollTop<=24);
      const frame=requestAnimationFrame(()=>{
        if(nearBottom.current)el.scrollTop=el.scrollHeight;
        positioning.current=false;
      });
      return()=>{cancelAnimationFrame(frame);positioning.current=false;};
    }
  },[uniqueMessages,isLoading,connected]);
  // Keep the latest message visible as images, fonts, keyboard and typing UI resize.
  useLayoutEffect(()=>{
    const el=scrollContainerRef.current,inner=feedInnerRef.current;
    if(!connected||isLoading||!el||!inner||typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(()=>{
      if(!isInitialLoadRef.current&&nearBottom.current&&!anchor.current)el.scrollTop=el.scrollHeight;
    });
    observer.observe(el);observer.observe(inner);
    return()=>observer.disconnect();
  },[connected,isLoading]);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!connected || !inputMessage.trim() || sending.current) return;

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
    const result = await sendMessage(inputMessage, replyTarget?.id).catch(()=>({success:false,error:'Ayyo, send failed. Retry.'}));
    sending.current=false;setIsSending(false);
    if (!result.success) { setValidationError(result.error || "Ayyo, message not sent."); return; }
    nearBottom.current=true;
    scrollContainerRef.current?.scrollTo({top:scrollContainerRef.current.scrollHeight});
    setInputMessage('');
    inputMessageRef.current = '';
    suggestedDraft.current=null;
    setReplyTarget(null);
    setValidationError(null);
    lastMessageTimeRef.current = now;
  };

  // Handle voice message
  const handleVoiceMessage = async (voiceUrl: string, duration: number, size: number, replyTo?: string, cloudinaryPublicId?: string, attachmentToken?: string) => {
    const result = await sendVoiceMessage(voiceUrl, duration, size, replyTo, cloudinaryPublicId, attachmentToken);
    if (!result.success) {
      setValidationError(result.error || 'Failed to send voice message');
      throw new Error(result.error || 'Failed to send voice message');
    } else {
      setReplyTarget(null);
      setValidationError(null);
      lastMessageTimeRef.current = Date.now();
    }
  };

  const handleImageSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await sendImageFile(file);
  };
  const sendImageFile = async (file:File, caption=inputMessage, fromShare=false) => {
    if (!connected || sending.current) return;
    try{validateImageFile(file);}catch(err){setValidationError(err instanceof Error?err.message:'Invalid image');return;}
    const now = Date.now();
    if (now - lastMessageTimeRef.current < MESSAGE_COOLDOWN) {
      setValidationError(`Please wait ${MESSAGE_COOLDOWN / 1000}s before sending another message`);
      return;
    }
    sending.current = true;
    setIsSending(true);
    setIsImageUploading(true);
    stop();
    try {
      const uploaded = await uploadImage(file);
      const result = await sendImageMessage(uploaded.url, uploaded.publicId, replyTarget?.id, caption.trim() || undefined, uploaded.attachmentToken);
      if (!result.success) throw new Error(result.error || 'Failed to send image');
      setReplyTarget(null);
      if(fromShare)setShared(null);
      else setInputMessage('');
      if(!fromShare){inputMessageRef.current = '';suggestedDraft.current=null;}
      setValidationError(null);
      lastMessageTimeRef.current = Date.now();
      nearBottom.current = true;
      scrollContainerRef.current?.scrollTo({ top: scrollContainerRef.current.scrollHeight });
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Image upload failed. Try again.');
    } finally {
      sending.current = false;
      setIsSending(false);
      setIsImageUploading(false);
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

  const suggest=(text:string)=>{
    if(sending.current||(inputMessageRef.current.trim()&&inputMessageRef.current!==suggestedDraft.current))return;
    suggestedDraft.current=text;
    inputMessageRef.current=text;
    setInputMessage(text);
    // Topic browsing changes the draft only. Do not summon the keyboard or emit typing.
    stop();
  };
  return (
    <LivingWorld recording={isVoiceRecording} connected={connected} presence={presence} messageCount={socketMessages.length} prompt={suggest}>
      {mascot=><div className="living-chat">
        <header className="chat-header">
          <div className="status"><Users size={15}/><span>{connected?onlineUsers+' lurking':'Offline'}</span></div>
          <h1 lang="ml">കരക്കമ്പി.</h1>
          <div className="status" role="status">{connected?<Wifi size={15}/>:<WifiOff size={15}/>}<span>{connected?'Live':'Connecting'}</span></div>
        </header>
        <div className="living-feed" ref={scrollContainerRef} onScroll={handleScroll} onTouchStart={beginPullToRefresh} onTouchEnd={finishPullToRefresh} onTouchCancel={()=>{pullStartY.current=null;}}>
          {!connected?<OfflineMascot dialogue="Ayyo, kambi potti! Reconnecting..."/>:error?.startsWith('Failed to load messages')?<OfflineMascot dialogue="Kambi load aayilla. Swipe down to try again."/>:<>
            {isAtHistoryTop&&hasMore&&uniqueMessages.length>0&&<button type="button" className="chat-history-action" disabled={isLoadingOlder||isLoading} onClick={()=>void loadOlderMessages()}>{isLoadingOlder?'Loading older messages…':error?.startsWith('Could not load older')?'Retry loading older messages':'Load older messages'}</button>}
            <div className="chat-feed-inner" ref={feedInnerRef}>
              {isLoading&&<p className="chat-notice" role="status">Kambi load aavunnu...</p>}
              {error&&<p className="chat-notice" role="alert">{error}</p>}
              {syncError&&<p className="chat-notice" role="status">Some messages missed. <button type="button" onClick={()=>void refreshLatestMessages()} disabled={isLoading}>Reload latest messages</button></p>}
              {!isLoading&&!uniqueMessages.length&&<p className="chat-notice">Ellarum evide poyi? Enthengilum para!</p>}
              {uniqueMessages.map((msg,index)=>{
                const date=getDateSeparator(msg,uniqueMessages[index-1]);
                return <React.Fragment key={msg.id}>{date&&<div className="living-date">{date}</div>}<MessageBubble message={msg} onReply={setReplyTarget} repliedMessage={msg.replyTo?messageMap.get(msg.replyTo):null} scrollToMessage={scrollToMessage}/></React.Fragment>;
              })}
            </div>
          </>}
        </div>
        <footer className="chat-footer">
          {showScrollToBottom&&<button className="jump-bottom" type="button" aria-label="Latest messages" onClick={()=>{nearBottom.current=true;const el=scrollContainerRef.current;if(el)el.scrollTo({top:el.scrollHeight,behavior:'smooth'});}}><ArrowDown size={19}/></button>}
          <TypingMascot count={connected?typingCount:0}/>
          {replyTarget&&<div className="chat-reply"><span>Replying to: {replyTarget.voiceUrl?'Voice message':replyTarget.text||(replyTarget.imageUrl?'Photo':'Earlier message')}</span><button type="button" aria-label="Cancel reply" title="Cancel reply" onClick={()=>setReplyTarget(null)}><X size={18}/></button></div>}
          {shared&&<section className="chat-share-review" aria-label="Review shared content"><strong>Share to Karakkambi</strong>{shared.image&&<span>Image: {shared.image.name}</span>}<textarea aria-label="Shared text" value={shared.text} onChange={e=>setShared({...shared,text:e.target.value})} disabled={isSending}/>{shared.text.length>MAX_MESSAGE_LENGTH&&<span role="alert">Shorten shared text to {MAX_MESSAGE_LENGTH} characters.</span>}<div><button type="button" disabled={isSending} onClick={()=>setShared(null)}>Discard</button>{shared.image?<button type="button" disabled={!connected||isSending||isVoiceRecording||shared.text.length>MAX_MESSAGE_LENGTH} onClick={()=>void sendImageFile(shared.image!,shared.text,true)}>Send image</button>:<button type="button" disabled={isSending||isVoiceRecording||Boolean(inputMessage.trim())||!shared.text.trim()||shared.text.length>MAX_MESSAGE_LENGTH} onClick={()=>{suggestedDraft.current=null;inputMessageRef.current=shared.text;setInputMessage(shared.text);setShared(null);messageInputRef.current?.focus()}}>Use in composer</button>}</div>{!shared.image&&inputMessage.trim()&&<span>Send or clear your existing draft first.</span>}</section>}
          {isImageUploading&&<p className="chat-upload-status" role="status">Preparing and uploading image…</p>}
          {isVoiceRecording?<VoiceRecorder onVoiceMessage={handleVoiceMessage} replyTo={replyTarget?.id} onCancel={cancelVoiceRecording}/>:<form className="composer" onSubmit={handleSubmit}>
            <div className="composer-field">
            {mascot}
            <input ref={messageInputRef} type="text" aria-label="Message" placeholder="Enthengilum para..." value={inputMessage} maxLength={MAX_MESSAGE_LENGTH} readOnly={isSending} onChange={e=>{suggestedDraft.current=null;inputMessageRef.current=e.target.value;setInputMessage(e.target.value);activity(Boolean(e.target.value.trim()));setValidationError(null)}} onBlur={stop} onKeyDown={e=>{if(e.key==='Enter'&&e.nativeEvent.isComposing)e.preventDefault()}} autoComplete="off"/>
            <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Choose image" className="chat-image-input" onChange={handleImageSelection}/>
            <button type="button" aria-label="Upload image" title="Upload image" disabled={!connected||isSending} onClick={()=>imageInputRef.current?.click()}><ImagePlus size={19}/></button>
            </div>
            <button type="button" aria-label="Record voice message" disabled={!connected||isSending} onClick={toggleVoiceRecording}><Mic size={19}/></button>
            <button type="submit" aria-label={isSending?'Sending':'Send message'} disabled={!connected||isSending||!inputMessage.trim()}><Send size={19}/></button>
          </form>}
          {validationError&&<p className="chat-error" role="alert">{validationError}</p>}
        </footer>
      </div>}
    </LivingWorld>
  );
};
