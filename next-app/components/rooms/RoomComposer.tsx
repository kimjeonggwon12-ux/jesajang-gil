'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useRef,useState,type FormEvent} from 'react';
import {roomFileError,type RoomAttachment} from '../../lib/rooms';
import {roomPhoto,uploadRoomDocument} from '../../lib/room-files';
type Request=<T>(action:string,body:Record<string,unknown>)=>Promise<T>;
export default function RoomComposer({request,busy,onBusy,onSent,notify}:{request:Request;busy:boolean;onBusy:(value:boolean)=>void;onSent:()=>Promise<void>;notify:(message:string,error?:boolean)=>void}){
  const [text,setText]=useState(''),[attachments,setAttachments]=useState<RoomAttachment[]>([]),[status,setStatus]=useState('');
  const pending=useRef(false),nextId=useRef(0),fileInput=useRef<HTMLInputElement>(null);
  async function addFiles(files:File[]){if(pending.current||busy)return;pending.current=true;onBusy(true);notify('');const added:RoomAttachment[]=[];const errors:string[]=[];try{for(const file of files){if(attachments.length+added.length>=10){errors.push('한 번에 10개까지 보낼 수 있어요.');break;}const error=roomFileError(file);if(error){errors.push(`${file.name}: ${error}`);continue;}try{added.push({id:++nextId.current,name:file.name,...(file.type.startsWith('image/')?{photo:await roomPhoto(file)}:{file})});}catch(error){errors.push((error as Error).message);}}setAttachments(rows=>[...rows,...added]);if(errors.length)notify(errors.join(' '),true);}finally{pending.current=false;onBusy(false);if(fileInput.current)fileInput.current.value='';}}
  async function send(event:FormEvent){event.preventDefault();if(pending.current||busy||(!text.trim()&&!attachments.length))return;pending.current=true;onBusy(true);notify('');const jobs=attachments.length?attachments:[null],message=text.trim();let sent=0;
    try{for(let i=0;i<jobs.length;i++){const item=jobs[i];setStatus(jobs.length>1?`보내는 중 ${i+1}/${jobs.length}…`:item?.file?`${item.name} 올리는 중…`:'보내는 중…');const body:Record<string,unknown>={text:i===0?message:''};if(item?.photo)body.photo=item.photo;
      if(item?.file){const uploaded=await uploadRoomDocument(item,request);setAttachments(rows=>rows.map(row=>row.id===item.id?{...row,uploaded}:row));body.file=uploaded;}
      await request('sendRoomMessage',body);sent++;if(i===0)setText('');if(item)setAttachments(rows=>rows.filter(row=>row.id!==item.id));
    }setStatus('');}catch(error){notify((error as Error).message||'보내지 못했어요.',true);setStatus('');}
    finally{try{if(sent)await onSent();}finally{pending.current=false;onBusy(false);}}
  }
  return <form className="classic-room-composer" onSubmit={send} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();void addFiles([...event.dataTransfer.files]);}}>
    <div className="room-attachments">{attachments.map(item=><div key={item.id}>{item.photo?<img src={appPath(item.photo)} alt={item.name}/>:<span>{item.name} · {Math.ceil((item.file?.size||0)/1024).toLocaleString()}KB</span>}<button className="text-button" type="button" disabled={busy} onClick={()=>setAttachments(rows=>rows.filter(r=>r.id!==item.id))} aria-label={`${item.name} 첨부 빼기`}>첨부 빼기</button></div>)}</div>
    {status?<p className="tr-sending" role="status">{status}</p>:null}
    <div className="tr-in"><button type="button" className="ib" aria-label="사진·문서 첨부" title="사진·파일 첨부 (PPT·한글·PDF·사진)" disabled={busy||attachments.length>=10} onClick={()=>fileInput.current?.click()}>📎</button><input ref={fileInput} type="file" hidden multiple accept="image/*,.pdf,.ppt,.pptx,.pps,.ppsx,.hwp,.hwpx" disabled={busy||attachments.length>=10} onChange={e=>void addFiles([...e.target.files||[]])}/><textarea aria-label="대화 내용" maxLength={3000} rows={1} value={text} disabled={busy} onChange={e=>setText(e.target.value)} onPaste={event=>{const files=[...event.clipboardData.files];if(files.length){event.preventDefault();void addFiles(files);}}} placeholder="메시지 · 파일은 끌어다 놓아도 돼요"/><button className="send" disabled={busy}>보내기</button></div>
  </form>;
}
