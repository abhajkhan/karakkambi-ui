import axios from 'axios';
import type {Message} from '../types';
const base=(import.meta.env.VITE_SOCKET_URL||'http://localhost:4000').replace(/\/$/,'');
export type Cursor={createdAt:string;id:string};
export async function get_messages(cursor?:Cursor,signal?:AbortSignal):Promise<Message[]>{
 const {data}=await axios.get<{messages:Message[]}>(base+'/api/messages',{params:cursor?{cursor:cursor.createdAt,cursorId:cursor.id}:{},signal,timeout:15000});
 return data.messages;
}
