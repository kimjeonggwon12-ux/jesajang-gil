'use client';
import {appPath} from '../../../shared/app-path.mjs';
import {useEffect,useState} from 'react';
import './GospelGuide.css';
export default function GospelGuide(){
 const [text,setText]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  void fetch(appPath('/assets/guide/hapdang/post.html'),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('지침을 불러오지 못했어요.');return r.text();}).then(value=>{if(active)setText(value);}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[]);
 return <details className="pz-gcard" open><summary><div><div className="t"><span className="no">지침 1</span>센터 인도 합당한 자 기준</div><div className="s">도마지파 공통 · 복음방 운영 교사용</div><div className="d">2026.12.08 게시</div></div></summary>{error?<p role="alert">{error}</p>:<div className="gd-post" dangerouslySetInnerHTML={{__html:text}}/>}<details className="gd-slides"><summary>🖼️ 원본 슬라이드 10장 보기</summary>{Array.from({length:10},(_,i)=><a key={i} aria-label={'센터 인도 합당한 자 기준 '+(i+1)+'쪽'} href={appPath('/assets/guide/hapdang/'+(i+1)+'.jpg')} target="_blank" rel="noopener"><img loading="lazy" style={{width:'100%'}} src={appPath('/assets/guide/hapdang/'+(i+1)+'.jpg')} alt={'센터 인도 합당한 자 기준 '+(i+1)+'쪽'}/></a>)}</details></details>;
}
