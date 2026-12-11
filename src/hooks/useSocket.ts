import {foregroundToken} from '../services/pushService';
import {useEffect,useState,useCallback,useRef} from 'react';
import {io,Socket} from 'socket.io-client';
import type {Message,MessagePayload} from '../types';
import {mergeMessages} from '../utils/messages';
import {get_messages} from '../services/messageService';
type Result={success:boolean;error?:string;message?:Message;duplicate?:boolean};
export function useSocket(serverUrl:string){
 const [socket,setSocket]=useState<Socket|null>(null),[messages,setMessages]=useState<Message[]>([]),[onlineUsers,setOnlineUsers]=useState(0),[connected,setConnected]=useState(false),[typingCount,setTypingCount]=useState(0),[presence,setPresence]=useState<{kind:'join'|'leave';sequence:number}|null>(null);
 const [syncError,setSyncError]=useState(false);
 const last=useRef<Message|null>(null), pending=useRef(new Map<string,string>());
 const append=useCallback((incoming:Message[])=>{if(!incoming.length)return;const merged=mergeMessages(last.current?[last.current]:[],incoming);last.current=merged.at(-1)??null;setMessages(prev=>mergeMessages(prev,incoming));},[]);
 useEffect(()=>{
  const s=io(serverUrl,{auth:{history:'rest'},transports:['websocket','polling'],tryAllTransports:true,reconnection:true,reconnectionAttempts:Infinity,reconnectionDelay:1000,reconnectionDelayMax:10000,timeout:20000,autoConnect:false});
  const foreground=()=>{if(s.connected)s.emit('push:foreground',document.visibilityState==='visible'&&document.hasFocus()?foregroundToken():null);};
  const heartbeat=setInterval(foreground,20000);document.addEventListener('visibilitychange',foreground);window.addEventListener('focus',foreground);window.addEventListener('blur',foreground);window.addEventListener('karakkambi:push-change',foreground);
  let sync:AbortController|null=null, hasConnected=false;
  const disconnect=()=>{sync?.abort();setConnected(false);setTypingCount(0);setOnlineUsers(0);setPresence(null)};
  s.on('connect',()=>{foreground();setConnected(true);sync?.abort();const controller=new AbortController();sync=controller;const checkpoint=last.current;const reconnect=hasConnected;hasConnected=true;void(async()=>{try{
   if(!reconnect)return; // Initial history is loaded by ChatRoom, reconnects recover the gap.
   let page=await get_messages(undefined,controller.signal);const collected=[...page];let pages=1;
   while(checkpoint&&page.length===50&&!page.some(m=>m.id===checkpoint.id)&&Date.parse(page[0].createdAt)>=Date.parse(checkpoint.createdAt)&&pages<10){page=await get_messages(page[0],controller.signal);collected.push(...page);pages++;}
   if(!controller.signal.aborted){append(collected);setSyncError(Boolean(checkpoint&&pages===10&&!collected.some(m=>m.id===checkpoint.id)));}
  }catch{if(!controller.signal.aborted)setSyncError(true);}})();});
  s.on('disconnect',disconnect);s.on('connect_error',disconnect);
  s.on('new_message',(m:Message)=>append([m]));
  s.on('typing:count',(n:number)=>{if(Number.isSafeInteger(n)&&n>=0)setTypingCount(n)});
  s.on('presence:join',()=>setPresence(p=>({kind:'join',sequence:(p?.sequence??0)+1})));
  s.on('presence:leave',()=>setPresence(p=>({kind:'leave',sequence:(p?.sequence??0)+1})));
  s.on('online_count',(n:number)=>setOnlineUsers(n));
  setSocket(s);s.connect();
  return()=>{clearInterval(heartbeat);document.removeEventListener('visibilitychange',foreground);window.removeEventListener('focus',foreground);window.removeEventListener('blur',foreground);window.removeEventListener('karakkambi:push-change',foreground);sync?.abort();s.removeAllListeners();s.disconnect();};
 },[serverUrl,append]);
 const send=useCallback(async(payload:MessagePayload):Promise<Result>=>{
  if(!socket?.connected)return {success:false,error:'Not connected to server'};
  const key=JSON.stringify(payload);let id=pending.current.get(key);if(!id){id=crypto.randomUUID();if(pending.current.size>=100)pending.current.delete(pending.current.keys().next().value!);pending.current.set(key,id);}
  try{const result:Result=await socket.timeout(10000).emitWithAck('send_message',{...payload,clientMessageId:id});if(result.success&&result.message)append([result.message]);pending.current.delete(key);return result;}
  catch{return {success:false,error:'Delivery unconfirmed. Retry the same message.'};}
 },[socket,append]);
 const sendMessage=useCallback((text:string,replyTo?:string)=>send({text,replyTo}),[send]);
 const sendVoiceMessage=useCallback((voiceUrl:string,voiceDuration:number,voiceSize:number,replyTo?:string,cloudinaryPublicId?:string,attachmentToken?:string)=>send({voiceUrl,voiceDuration,voiceSize,replyTo,cloudinaryPublicId,attachmentToken}),[send]);
 const sendImageMessage=useCallback((imageUrl:string,imagePublicId:string,replyTo?:string,text?:string,attachmentToken?:string)=>send({imageUrl,imagePublicId,replyTo,text,attachmentToken}),[send]);
 return {socket,messages,sendMessage,sendVoiceMessage,sendImageMessage,onlineUsers,connected,typingCount,presence,syncError};
}
