'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Modal} from '../Ui';
import {takeFeedbackJoinTurn} from '../../lib/feedback-join';

// 11/19(사용자): "교사님! 피드백방을 만들어 함께하면 우리가 더 연합할 수 있습니다. 혼자보다는 함께!" — 들어오면 기기마다 하루 한 번.
export default function FeedbackJoinPopup(){
  const router=useRouter(),[open,setOpen]=useState(false);
  useEffect(()=>{
    let tries=0,timer=setTimeout(function check(){
      // 다른 창(PIN 확인·설치 안내 등)이 떠 있으면 닫힌 뒤에(3초 간격, 최대 20번).
      if(document.querySelector('dialog[open]')){if(++tries<=20)timer=setTimeout(check,3000);return;}
      let storage:Storage|null=null;try{storage=localStorage;}catch{}
      if(takeFeedbackJoinTurn(storage))setOpen(true);
    },1800);
    return()=>clearTimeout(timer);
  },[]);
  if(!open)return null;
  const close=()=>setOpen(false);
  return <Modal title="피드백방 함께하기" variant="sheet" onClose={close}>
    <div style={{textAlign:'center',padding:'6px 4px 2px'}}>
      <div style={{fontSize:44,lineHeight:1}} aria-hidden="true">🤝</div>
      <div style={{marginTop:12,fontSize:24,fontWeight:900,color:'#0B4D3A',letterSpacing:'-.04em'}}>교사님!</div>
      <p style={{marginTop:10,fontSize:17,fontWeight:700,color:'#1f2a26',lineHeight:1.65,letterSpacing:'-.03em',wordBreak:'keep-all'}}><b style={{color:'#00875F'}}>피드백방</b>을 만들어 함께하면<br/>우리가 더 <b style={{background:'linear-gradient(transparent 55%,#FFE45C 55%)'}}>연합</b>할 수 있습니다.</p>
      <div style={{margin:'18px auto 0',display:'inline-block',padding:'10px 22px',borderRadius:999,background:'#00AE82',color:'#fff',fontSize:20,fontWeight:900,letterSpacing:'-.03em',boxShadow:'0 4px 0 #00875F'}}>혼자보다는 함께!</div>
      <p style={{marginTop:18,fontSize:13.5,color:'#4b5651',fontWeight:700}}>섭외자 누르기 <span style={{color:'#00AE82'}}>›</span> 피드백방 <span style={{color:'#00AE82'}}>›</span> 함께할 분 초대</p>
    </div>
    <button type="button" className="primary" style={{width:'100%',height:50,marginTop:20,fontSize:16,fontWeight:800}} onClick={()=>{close();router.push('/activities');}}>💬 피드백방 만들러 가기</button>
  </Modal>;
}
