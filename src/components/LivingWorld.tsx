import { NotificationSettings } from './NotificationSettings';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import './LivingWorld.css';

const prompts = ['Oru gossip paranjalo?', 'Chaya or coffee?', 'Worst college memory?', 'Drop an unpopular opinion.'];
const moods = ['Enthada?', 'Enikku ikkili aavunnu!', 'Ninakku vere pani ille?', 'Okay, we are friends now.'];
export function LivingWorld({children, connected, typingCount, presence, messageCount, prompt, recording}: {children: ReactNode; recording:boolean; connected: boolean; typingCount: number; presence: {kind:'join'|'leave';sequence:number}|null; messageCount: number; prompt: (s:string)=>void}) {
 const [mode,setMode]=useState<'auto'|'day'|'night'>('auto');
 const [hour,setHour]=useState(new Date().getHours());
 const day=mode==='day'||(mode==='auto'&&hour>=6&&hour<18);
 const [hidden,setHidden]=useState(document.hidden);
 useEffect(()=>{const update=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update)},[]);
 const [fx,setFx]=useState(false), [ambient,setAmbient]=useState(false), [mood,setMood]=useState(0), [event,setEvent]=useState('');
 const audio=useRef<AudioContext|null>(null), lastCount=useRef(messageCount);
 const sound=useCallback((notes:number[])=>{if(!fx||recording||!audio.current||document.hidden)return; const c=audio.current; notes.forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+i*.085;o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*.72,t+.13);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.075,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.17);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+.18)})},[fx,recording]);
 const unlock=async()=>{try{audio.current??=new AudioContext();await audio.current.resume();return true}catch{return false}};
 useEffect(()=>{const t=setInterval(()=>setHour(new Date().getHours()),15000);return()=>clearInterval(t)},[]);
 useEffect(()=>()=>{const context=audio.current;audio.current=null;if(context)void context.close()},[]);
 useEffect(()=>{if(!connected||!presence){setEvent('');return}setEvent(presence.kind==='join'?'Dhe, someone joined!':'Oraal scoot aayi.');sound(presence.kind==='join'?[440,660]:[440,290]);const timeout=setTimeout(()=>setEvent(''),2800);return()=>clearTimeout(timeout)},[presence,connected,sound]);
 useEffect(()=>{if(messageCount>lastCount.current)sound([620,830]);lastCount.current=messageCount},[messageCount,sound]);
 useEffect(()=>{if(!ambient||recording||!audio.current)return;const c=audio.current,b=c.createBuffer(1,c.sampleRate*4,c.sampleRate),d=b.getChannelData(0);let v=0;for(let i=0;i<d.length;i++){v=(v+.025*(Math.random()*2-1))/1.025;d[i]=v*3}const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;s.loop=true;f.type='lowpass';f.frequency.value=day?1100:420;g.gain.value=document.hidden?0:.09;s.connect(f);f.connect(g);g.connect(c.destination);s.start();const visibility=()=>g.gain.setTargetAtTime(document.hidden?0:.09,c.currentTime,.2);document.addEventListener('visibilitychange',visibility);return()=>{s.stop();s.disconnect();f.disconnect();g.disconnect();document.removeEventListener('visibilitychange',visibility)}},[ambient,day,recording]);
 return <div className={'living-world '+(day?'day':'night')+(hidden?' world-hidden':'')} onClickCapture={e=>{if((e.target as HTMLElement).closest('button'))sound([490])}}>
 <div className="living-land" aria-hidden="true"><div className="living-orb"/><div className="living-cloud c1"/><div className="living-cloud c2"/><div className="living-hill h1"/><div className="living-hill h2"/><div className="living-hill h3"/>{Array.from({length:24},(_,i)=><i className="living-fly" key={i} style={{left:((i*37+11)%97)+'%',top:(15+i*23%80)+'%',animationDelay:-(i%9)+'s'}}/>)}</div>
 <div className="living-tools"><NotificationSettings/><button aria-label="Change theme" onClick={()=>{setMode(mode==='auto'?'day':mode==='day'?'night':'auto');sound([330,660])}}>{mode==='auto'?'Auto':mode==='day'?'☀':'☾'}</button><button aria-pressed={fx} onClick={async()=>{if(await unlock())setFx(!fx)}}>FX {fx?'on':'off'}</button><button aria-pressed={ambient} onClick={async()=>{if(await unlock())setAmbient(!ambient)}}>♫ {ambient?'on':'off'}</button></div>
 {children}
 <div className="living-side"><button className="living-pet" aria-label="Poke mascot" onClick={()=>{setMood(x=>(x+1)%moods.length);sound([760,380,900])}}><Ghost/></button><span>{moods[mood]}</span><button className="living-prompt" onClick={()=>prompt(prompts[Math.floor(Math.random()*prompts.length)])}>✦ Start some chaos</button></div>
 <div className={'living-typing '+(connected&&typingCount>0?'active':'')} aria-hidden={!(connected&&typingCount>0)}><div className="living-typing-ghost"><Ghost/>{typingCount>1&&<Ghost/>}</div><span role="status">{connected&&typingCount>0?(typingCount===1?'Aaro entho cook cheyyunnund...':`${typingCount} people cooking something...`):''}</span></div>
 {connected&&event&&<div key={presence?.sequence} className={'living-peek living-presence '+presence?.kind} role="status"><Ghost/><span>{event}</span></div>}
 </div>
}
function Ghost(){return <svg viewBox="0 0 110 110" aria-hidden="true"><path d="M18 53C12 7 95 7 92 53L96 87Q98 103 83 94L73 87Q61 105 50 94L40 87Q23 105 16 91Z" fill="#f8d9aa" stroke="#544b65" strokeWidth="2.5"/><path d="M51 19Q33 1 51 2Q68 0 61 18" fill="#a6cba2" stroke="#544b65" strokeWidth="2"/><g className="living-eyes"><ellipse cx="39" cy="54" rx="9" ry="12" fill="#fff8e6"/><ellipse cx="72" cy="54" rx="9" ry="12" fill="#fff8e6"/><ellipse cx="40" cy="55" rx="5" ry="7" fill="#39354a"/><ellipse cx="73" cy="55" rx="5" ry="7" fill="#39354a"/></g><path d="M48 72Q55 80 63 72" stroke="#544b65" strokeWidth="2.5" fill="none" strokeLinecap="round"/></svg>}
