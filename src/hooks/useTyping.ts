import {useCallback,useEffect,useRef} from 'react';
import type {Socket} from 'socket.io-client';
const IDLE=2000, REFRESH=1500;
export function useTyping(socket:Socket|null,connected:boolean){
 const last=useRef(0),active=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const stop=useCallback(()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;if(active.current&&socket?.connected)socket.volatile.emit('typing:stop');active.current=false;last.current=0;},[socket]);
 const activity=useCallback((nonempty:boolean)=>{if(!nonempty||!connected||!socket?.connected||document.hidden){stop();return;}const now=Date.now();if(!active.current||now-last.current>=REFRESH){socket.volatile.emit('typing:start');active.current=true;last.current=now;}if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(stop,IDLE);},[socket,connected,stop]);
 useEffect(()=>{const visibility=()=>{if(document.hidden)stop();};document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',stop);socket?.on('disconnect',stop);return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',stop);socket?.off('disconnect',stop);stop();};},[socket,stop]);
 return {activity,stop};
}
