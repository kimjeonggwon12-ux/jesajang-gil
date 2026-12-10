'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useRef,useState,type FormEvent} from 'react';
import {useMember} from '../MemberArea';
import {ErrorNote,ImageZoom} from '../Ui';
import {useQuery} from '../../lib/use-query';
import {imageSource} from '../../lib/activity-photo';
import {calendarPhoto} from '../../lib/calendar-photo';
import type {Cheer} from '../../lib/calendar';
export default function EventCheers({eventId,busy,onBusy,onChanged,onNotice}:{eventId:string;busy:boolean;onBusy:(v:boolean)=>void;onChanged:()=>void;onNotice:(message:string,error?:boolean)=>void}){
  const {request,access}=useMember(),result=useQuery<{rows:Cheer[]}>('getEventCheers',{eventId}),pending=useRef(false),[text,setText]=useState(''),[photos,setPhotos]=useState<string[]>([]),[zoom,setZoom]=useState('');
  async function pick(files:File[]){
    if(pending.current||busy)return;
    const added:string[]=[];
    pending.current=true;onBusy(true);
    try{
      for(const file of files.slice(0,4-photos.length)){
        if(!file.type.startsWith('image/'))throw Error('사진 파일을 골라 주세요.');
        added.push(await calendarPhoto(file));
      }
    }catch(error){onNotice((error as Error).message,true);}
    finally{
      if(added.length)setPhotos(current=>[...current,...added]);
      pending.current=false;onBusy(false);
    }
  }
  async function send(e:FormEvent){e.preventDefault();if(pending.current||busy)return;if(!text.trim()&&!photos.length){onNotice('응원 글이나 사진을 넣어 주세요.',true);return;}pending.current=true;onBusy(true);try{await request('saveEventCheer',{eventId,body:text.trim(),photos});setText('');setPhotos([]);onNotice('응원을 남겼어요! 🙌');result.reload();onChanged();}catch(error){onNotice((error as Error).message,true);}finally{pending.current=false;onBusy(false);}}
  async function erase(cheerId:string){if(pending.current||busy||!window.confirm('이 응원을 지울까요?'))return;pending.current=true;onBusy(true);try{await request('deleteEventCheer',{cheerId});result.reload();onChanged();}catch(error){onNotice((error as Error).message,true);}finally{pending.current=false;onBusy(false);}}
  const rows=result.data?.rows;
  return <section className="classic-event-cheers"><div className="cal-ch-t">💬 응원 · 행사 사진{rows?.length?<small>{rows.length}</small>:null}</div>
    <ErrorNote message={result.error} retry={result.reload}/>
    {result.loading?<div className="cal-hint" role="status">응원을 불러오는 중...</div>:rows&&!rows.length?<div className="cal-hint">아직 응원이 없어요. 첫 응원과 행사 사진을 남겨 주세요!</div>:rows?.map(row=><article className="cal-ch" key={row.cheerId}>
      <div className="cal-ch-h"><b>{row.name||'교사'}</b>{row.dept&&<span>{row.dept}</span>}<time>{row.createdAt.slice(5,16).replace('-','/')}</time>{(row.isMine||access.isAdmin)&&<button type="button" disabled={busy} onClick={()=>void erase(row.cheerId)}>삭제</button>}</div>
      {row.body&&<div className="cal-ch-b">{row.body}</div>}
      {!!row.photos.length&&<div className="cal-ch-ph">{row.photos.map((url,i)=><button type="button" className="cal-ch-open" key={url} aria-label={'행사 사진 '+(i+1)+' 확대'} onClick={()=>setZoom(url)}><img alt="행사 사진" src={appPath(imageSource(url,960))} loading="lazy" onError={e=>{if(!e.currentTarget.dataset.original){e.currentTarget.dataset.original='true';e.currentTarget.src=url;}}}/></button>)}</div>}
    </article>)}
    <form className="cal-ch-w" onSubmit={send}><fieldset disabled={busy}>
      <textarea aria-label="응원 내용" placeholder="응원의 한마디, 행사 소식을 남겨 주세요 🙌" rows={2} value={text} maxLength={500} onChange={e=>setText(e.target.value)}/>
      {!!photos.length&&<div className="cal-ch-ph">{photos.map((photo,i)=><span key={photo}><img src={appPath(photo)} alt={`첨부 사진 ${i+1}`}/><button type="button" aria-label={'첨부 사진 '+(i+1)+' 빼기'} onClick={()=>setPhotos(p=>p.filter((_,n)=>n!==i))}>✕</button></span>)}</div>}
      <div className="cal-ch-act"><label>📷 행사 사진 {photos.length}/4<input type="file" hidden accept="image/*" multiple disabled={busy||photos.length>=4} onChange={e=>{void pick([...e.target.files||[]]);e.target.value='';}}/></label><button>{busy?'올리는 중...':'올리기'}</button></div>
    </fieldset></form>
    {zoom&&<ImageZoom src={zoom} onClose={()=>setZoom('')}/>}
  </section>;
}
