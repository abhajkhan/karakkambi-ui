import type {Message} from '../types';
export function mergeMessages(...groups:Message[][]):Message[]{
 const byId=new Map<string,Message>();
 for(const group of groups)for(const m of group)byId.set(m.id,m);
 return [...byId.values()].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id));
}
