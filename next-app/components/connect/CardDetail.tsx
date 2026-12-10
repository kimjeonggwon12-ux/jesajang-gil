'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useState} from 'react';
import {useQuery} from '../../lib/use-query';
import {useMember} from '../MemberArea';
import {sameMember} from '../../lib/home-activity';
import {CONNECT_ITEMS,CONNECT_ROLES,COOP_ITEMS,connectSchedule,type ConnectCard} from '../../lib/connect';
import {imageSource} from '../../lib/activity-photo';
import {ErrorNote,Loading,Modal,ImageZoom} from '../Ui';

export default function CardDetail({memberId,onClose,onChat}:{memberId:string;onClose:()=>void;onChat:(id:string,name:string)=>void}){
 const {request,session}=useMember();
 const result=useQuery<{card:ConnectCard|null;name?:string;dept?:string;region?:string}>('getConnectCard',{memberId});
 const [zoom,setZoom]=useState(false);
 const card=result.data?.card;
 const mine=card?.isMine||sameMember(memberId,session.account.memberId);
 const name=card?.name||result.data?.name||'교사';
 const digits=(card?.phone||'').replace(/\D/g,'');
 const fields:[string,string|string[]][] = card?[
  ['소개',[card.oneLiner,card.intro].filter(Boolean).join('\n')],
  ['전공',card.hasMajor?card.majorName||'있음':''],
  ['자격증',card.cert],
  ['가능 역할',card.roles.filter(role=>CONNECT_ROLES.includes(role))],
  ['가능 항목',card.roles.filter(role=>CONNECT_ITEMS.includes(role))],
  ['협력 항목',card.roles.filter(role=>COOP_ITEMS.includes(role)&&!CONNECT_ITEMS.includes(role))],
  ['가능 외국어',card.langs],
  ['가능 대상',card.targets],
  ['전문 분야 · 전도 기능',card.fields],
  ['추가 기록',card.tools],
  ['활동 가능 일정',connectSchedule(card)],
  ['전화번호',card.phone],
 ]:[];

 function record(){
  if(card)void request('recordMatch',{kind:'명함',refId:card.memberId,toId:card.memberId,toName:card.name}).catch(()=>{});
 }
 function openChat(){
  record();
  onChat(memberId,name);
 }

 return <Modal title={card?name+'님 명함':'교사 명함'} variant="sheet" onClose={onClose}>
  <ErrorNote message={result.error} retry={result.reload}/>
  {result.loading?<Loading/>:result.data&&(
   <>
    {card?(
     <>
      <div className="classic-profile-identity">
       {card.photoUrl?
        <button type="button" className="photo-button" aria-label="명함 사진 확대" onClick={()=>setZoom(true)}>
         <img src={appPath(imageSource(card.photoUrl))} alt={name+' 명함 사진'}/>
        </button>:
        <div className="classic-profile-portrait" aria-hidden="true">👤</div>}
       <div>
        <div className="classic-profile-name"><strong>{name}</strong>{card.tier&&<span className="cn-tier">{card.tier}</span>}</div>
        <div className="cn-hint"><span className="cn-dept">{card.dept} {card.region}</span></div>
        {card.oneLiner&&<div className="classic-profile-quote">“{card.oneLiner}”</div>}
       </div>
      </div>
      <dl className="cn-pf">{fields.map(([label,value])=>(
       <div className="cn-pf-sec" key={label}>
        <dt className="cn-pf-h">{label}</dt>
        <dd className={value.length?'cn-pf-v':'cn-pf-empty'}>
         {value.length?(Array.isArray(value)?value.join(', '):['자격증','추가 기록'].includes(label)?value.replace(/\s*[,，、]\s*/g,', ').trim():value):'비어 있음'}
        </dd>
       </div>
      ))}</dl>
      {mine?(
       <div className="classic-connect-sheet-footer">
        {!card.photoUrl&&<p className="cn-photo-need">📷 사진을 등록해주세요. (연결 › 내 명함)</p>}
        <div className="cn-hint">내 명함입니다.</div>
       </div>
      ):(
       <>
        {digits.length>=9&&<div className="classic-card-contact">
         <a href={appPath('tel:'+digits)} onClick={record}>📞 전화</a>
         <a href={appPath('sms:'+digits)} onClick={record}>💬 문자</a>
         <a className="tg" href={appPath('https://t.me/+'+(digits.startsWith('82')?digits:'82'+digits.replace(/^0/,'')))} target="_blank" rel="noopener" onClick={record}>✈️ 텔레그램</a>
        </div>}
        <div className="classic-connect-sheet-footer"><button className="text-button" onClick={openChat}>앱 안에서 채팅하기</button></div>
       </>
      )}
     </>
    ):(
     <div className="classic-connect-sheet-footer">
      <div className="classic-connect-empty-icon" aria-hidden="true">👤</div>
      <strong>{name}</strong>
      <p className="cn-hint">{result.data.dept} {result.data.region}</p>
      <p className="cn-hint">{mine?'아직 내 명함이 없어요. 연결 탭 내 명함에서 올려 주세요.':'아직 명함(내소개)을 올리지 않은 교사예요.'}</p>
      {!mine&&<button className="kko-btn-main" onClick={openChat}>💬 채팅하기</button>}
     </div>
    )}
    <div className="classic-connect-sheet-footer"><button className="text-button" onClick={onClose}>닫기</button></div>
   </>
  )}
  {zoom&&card&&<ImageZoom src={imageSource(card.photoUrl)} onClose={()=>setZoom(false)}/>}
 </Modal>;
}
