'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useRouter} from 'next/navigation';
import {useQuery} from '../../lib/use-query';
import type {PostList} from '../../lib/community';
import {imageSource} from '../../lib/activity-photo';
export default function StoryEvents({category,searching,version,onSelect,onWrite}:{category:string;searching:boolean;version:number;onSelect:(category:string)=>void;onWrite:()=>void}){
 const router=useRouter();
 const brag=useQuery<PostList>('listPlazaPosts',{category:'만남자랑',keyword:'',offset:0,limit:30,viewVersion:version}),cases=useQuery<PostList>('listPlazaPosts',{category:'사례',keyword:'',offset:0,limit:30,viewVersion:version});
 const unique=(values:string[])=>[...new Set(values.filter(Boolean))];const b=unique((brag.data?.rows||[]).map(p=>p.thumb)),c=unique((cases.data?.rows||[]).map(p=>p.thumb)),photos=unique([...b,...c]).slice(0,3),rest=c.filter(src=>!photos.includes(src)),casePhotos=(rest.length>=3?rest:unique([...rest,...c])).slice(0,3);
 const art=(kind:string,images:string[])=>images.length?<span className={kind+' n'+images.length} aria-hidden="true">{images.map(src=><i key={src}><img src={appPath(imageSource(src,160))} alt="" loading="lazy"/></i>)}</span>:null;
 return <><nav id="pzFeedTabs" className="pz-ftabs pz-evtabs" aria-label="열매 나눔 종류">{[['만남자랑','만남 사진 자랑하기','첫 만남 ~ 만남 단계'],['사례','사례','상담부터 시온산까지']].map(([key,title,sub])=>{
  const selected=!searching&&category===key;
  return <button key={key} className={(key==='만남자랑'?'c-brag':'c-case')+(selected?' on':'')} aria-pressed={selected} onClick={()=>onSelect(key)}><span className="pz-evt-tx"><b>{title}</b><small><em>{sub}</em></small></span>{art(key==='만남자랑'?'pz-film':'pz-print',key==='만남자랑'?photos:casePhotos)}</button>;
 })}</nav>{!searching?<div className={'pz-ev-strip '+(category==='만남자랑'?'brag':'case')}>
 {category==='만남자랑'?<>{art('pz-pol',photos)}<div className="pz-ev-tx"><span><em>첫 만남 ~ 만남 단계</em> 이야기를 사진과 함께 자랑해 주세요.<br/>사랑이 얼굴은 꼭 모자이크! 🙈</span><small>상담부터 시온산까지는 사례에 적어 주세요.</small></div><div className="pz-ev-btns"><button type="button" onClick={()=>router.push('/activities?new=1')}>📝 내 활동 기록도 남기기 ›</button></div><div className="pz-3cord"><i className="pz-3c-ic">🪢</i><div className="pz-3c-tx"><span className="pz-3c-tag">✨ EVENT</span><b>삼겹줄 챌린지</b><span className="pz-3c-v">삼겹 줄은 쉽게 끊어지지 아니하느니라 <em>(전 4:12)</em></span></div></div></>:<><div className="pz-ev-tx"><span><em>상담부터 시온산까지</em> 이어진 성공 사례를 나눠 주세요.<br/>사례를 쓰면 ☕ 커피 쿠폰 1장!</span><small>첫 만남부터 만남 단계까지는 만남 사진 자랑하기에 올려 주세요.</small></div><div className="pz-ev-btns"><button className="go" onClick={onWrite}>✍️ 성공 사례 쓰기</button><button type="button" onClick={()=>router.push('/activities?new=1')}>📝 내 활동 기록도 남기기 ›</button></div></>}
 </div>:null}</>;
}
