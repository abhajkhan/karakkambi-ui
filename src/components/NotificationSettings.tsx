import {useEffect,useState} from 'react';
import {Bell,BellOff} from 'lucide-react';
import {supported,currentSubscription,enablePush,disablePush,savedPreferences} from '../services/pushService';
import type {PushPrefs} from '../services/pushService';
export function NotificationSettings(){
 const [open,setOpen]=useState(false),[enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [frequency,setFrequency]=useState<PushPrefs['frequency']>(()=>savedPreferences()?.frequency??'grouped'),[quiet,setQuiet]=useState(()=>savedPreferences()?.quiet??false);
 useEffect(()=>{if(open)void currentSubscription().then(s=>setEnabled(Boolean(s))).catch(()=>{});},[open]);
 async function save(){setBusy(true);setError('');try{await enablePush({frequency,quiet,offset:new Date().getTimezoneOffset()});setEnabled(true);}catch(e){setError(e instanceof Error?e.message:'Could not enable notifications');}finally{setBusy(false);}}
 async function disable(){setBusy(true);setError('');try{await disablePush();setEnabled(false);}catch{setError('Could not confirm unsubscribe. Check browser notification settings.');}finally{setBusy(false);}}
 return <><button type="button" aria-label="Notification settings" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{enabled?<Bell size={15}/>:<BellOff size={15}/>}</button>{open&&<section className="notification-panel" aria-label="Notification settings"><strong>Don't miss the chaos 👀</strong><p>Private alerts, no message previews.</p>{!supported()?<p>Install to Home Screen on iPhone, or use a supported browser.</p>:<><label>Notify me about<select value={frequency} onChange={e=>setFrequency(e.target.value as PushPrefs['frequency'])}><option value="grouped">Grouped messages</option><option value="activity">Room becomes active</option></select></label><label><input type="checkbox" checked={quiet} onChange={e=>setQuiet(e.target.checked)}/> Quiet hours · midnight–6 AM</label><button disabled={busy} onClick={save}>{enabled?'Save preferences':'Enable notifications'}</button>{enabled&&<button disabled={busy} onClick={disable}>Turn off</button>}</>}{error&&<p role="alert">{error}</p>}<button onClick={()=>setOpen(false)}>Close</button></section>}</>;
}
