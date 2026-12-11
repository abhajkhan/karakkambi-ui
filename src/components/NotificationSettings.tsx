import {useEffect,useRef,useState} from 'react';
import {Bell,BellOff} from 'lucide-react';
import {supported,currentSubscription,enablePush,disablePush,savedPreferences} from '../services/pushService';
import type {PushPrefs} from '../services/pushService';

const invitationKey='karakkambi.push.invitation.v1';
const installed=()=>window.matchMedia('(display-mode: standalone)').matches||(navigator as Navigator & {standalone?:boolean}).standalone===true;
function seenInvitation(){try{return localStorage.getItem(invitationKey)==='1'}catch{return false}}
function rememberInvitation(){try{localStorage.setItem(invitationKey,'1')}catch{/* storage unavailable */}}

export function NotificationSettings(){
 const [open,setOpen]=useState(false),[invitation,setInvitation]=useState(false),[enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [frequency,setFrequency]=useState<PushPrefs['frequency']>(()=>savedPreferences()?.frequency??'grouped'),[quiet,setQuiet]=useState(()=>savedPreferences()?.quiet??false);
 const [preview,setPreview]=useState(()=>{const prefs=savedPreferences();return prefs?prefs.preview===true:true});
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null),invited=useRef(false);
 const shown=open||invitation;
 useEffect(()=>{
  const offer=()=>{
   if(invited.current||seenInvitation()||!supported()||Notification.permission!=='default'||savedPreferences())return;
   invited.current=true;rememberInvitation();setInvitation(true);
  };
  const media=window.matchMedia('(display-mode: standalone)');
  if(installed())offer();
  const changed=()=>{if(installed())offer();};
  media.addEventListener('change',changed);window.addEventListener('appinstalled',offer);
  return()=>{media.removeEventListener('change',changed);window.removeEventListener('appinstalled',offer);};
 },[]);
 useEffect(()=>{if(!open)return;let active=true;void currentSubscription().then(s=>{if(active)setEnabled(Boolean(s))}).catch(()=>{});return()=>{active=false};},[open]);
 useEffect(()=>{
  if(!shown)return;
  const close=()=>{setOpen(false);setInvitation(false);setError('');};
  const outside=(e:PointerEvent)=>{const target=e.target;if(target instanceof Node&&!panel.current?.contains(target)&&!trigger.current?.contains(target))close();};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){close();trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
 },[shown]);
 const close=()=>{setOpen(false);setInvitation(false);setError('');};
 async function save(){setBusy(true);setError('');try{await enablePush({frequency,quiet,preview,offset:new Date().getTimezoneOffset()});setEnabled(true);rememberInvitation();if(invitation)close();}catch(e){setError(e instanceof Error?e.message:'Could not enable notifications');}finally{setBusy(false);}}
 async function disable(){setBusy(true);setError('');try{await disablePush();setEnabled(false);}catch{setError('Could not confirm unsubscribe. Check browser notification settings.');}finally{setBusy(false);}}
 return <>
  <button ref={trigger} type="button" aria-label="Notification settings" aria-expanded={shown} aria-controls={shown?'notification-panel':undefined} onClick={()=>{if(shown)close();else{setError('');setOpen(true);}}}>{enabled?<Bell size={15}/>:<BellOff size={15}/>}</button>
  {shown&&<section ref={panel} id="notification-panel" className={'notification-panel'+(invitation?' notification-invitation':'')} role="dialog" aria-label={invitation?'Enable message notifications':'Notification settings'}>
   <strong>Don't miss the chaos 👀</strong>
   {invitation?<><p>Get a heads-up when new messages arrive, even when Karakkambi is closed. Message previews may appear on your lock screen. You can hide them in settings.</p><button type="button" disabled={busy} onClick={save}>{busy?'Enabling…':'Enable notifications'}</button><button type="button" className="notification-later" onClick={close}>Maybe later</button></>:<>
    <p>Choose how you receive message alerts.</p>
    {!supported()?<p>Install to Home Screen on iPhone, or use a supported browser.</p>:<>
     <label>Notify me about<select value={frequency} onChange={e=>setFrequency(e.target.value as PushPrefs['frequency'])}><option value="grouped">Grouped messages</option><option value="activity">Room becomes active</option></select></label>
     <label><input type="checkbox" checked={quiet} onChange={e=>setQuiet(e.target.checked)}/> Quiet hours · midnight–6 AM</label>
     <label><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> Show message previews on notifications</label>
     <button type="button" disabled={busy} onClick={save}>{enabled?'Save preferences':'Enable notifications'}</button>{enabled&&<button type="button" disabled={busy} onClick={disable}>Turn off</button>}
    </>}
    <button type="button" onClick={close}>Close</button>
   </>}
   {error&&<p role="alert">{error}</p>}
  </section>}
 </>;
}
