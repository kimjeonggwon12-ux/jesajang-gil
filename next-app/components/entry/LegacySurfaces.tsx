'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {useState,type ReactNode} from 'react';
import MemberArea,{useMember} from '../MemberArea';
import ClassicIcon from '../presentation/ClassicIcon';
import {Loading} from '../Ui';
import styles from './LegacySurfaces.module.css';

const Activities=dynamic(()=>import('../activities/Activities'),{loading:()=> <Loading/>});
const Calendar=dynamic(()=>import('../calendar/Calendar'),{loading:()=> <Loading/>});
const Connect=dynamic(()=>import('../connect/Connect'),{loading:()=> <Loading/>});
const Coaching=dynamic(()=>import('../coaching/Coaching'),{loading:()=> <Loading/>});

const adminCards = [
 {title:'통합',icon:'activity',text:'이번 달 결산 · 비활동자 · 센터 인도 실적 · 연결방 현황 · 전도 단계 분포'},
 {title:'부서별',icon:'connect',text:'조직별 요약 · 교역자·자문회·장년회·부녀회·청년회·기타 — 부서·지역별 교사 현황 · 활동 분포'},
 {title:'교사 명단',icon:'account',text:'부서별 지역장·교관 등록 · 교사 현황 · 최근 1년 센터 등록 · 등급 일괄 승인(교육부·전도부)'},
 {title:'연결 현황 관리',icon:'connect',text:'활동 신청 교사(명함) 현황 · 도와주세요 현황 · 매칭 건수 관리'},
 {title:'캘린더 관리',icon:'calendar',text:'전도 행사 등록·수정·삭제 · 스탭·기능자 신청 현황 · 세미나 참석자 집계(CSV)'},
] as const;
const activityLinks = [
 {label:'광장',href:'/plaza-room.html',icon:'calendar'},
 {label:'연결',href:'/connect-room.html',icon:'connect'},
 {label:'내활동',href:'/home.html',icon:'activity'},
 {label:'AI상담',href:'/feedback-room.html',icon:'ai'},
 {label:'교재',href:'/study-room.html',icon:'textbook'},
 {label:'관리',href:'/admin-home.html',icon:'admin'},
] as const;

export type LegacySurface='activities'|'admin'|'calendar'|'plaza'|'connect'|'coaching';

function LegacyAdminHome(){
 const {access}=useMember();
 // A의 구주소도 카드 제목은 표시하고, 일반 교사가 누르면 나의 교실을 연다.
 const destination=access.isAdmin?'/admin':'/activities';
 return <section className={styles.admin}>
  <header className={styles.adminHeader}>
   <div><h1>관리자 홈</h1><p>모든 관리자 화면의 진입점</p></div>
  </header>
  <nav className={styles.adminCards} aria-label="관리자 홈 메뉴">
   {adminCards.map(card=><Link className={styles.adminCard} key={card.title} href={destination} prefetch={false}>
    <i><ClassicIcon name={card.icon}/></i><span><b>{card.title}</b><small>{card.text}</small></span><span aria-hidden="true">›</span>
   </Link>)}
   <Link className={styles.lookup} href={destination} prefetch={false}>교사 통합 조회 (이름/고유번호로 개별 조회)</Link>
  </nav>
  <footer className={styles.footer}><Link href="/home.html" prefetch={false}>교사 어플로 가기</Link></footer>
 </section>;
}

function ActivityFrame(){
 const {access}=useMember();
 const [showCoaching,setShowCoaching]=useState(false);
 return <div className={styles.activities}>
  <div hidden={showCoaching}><Activities legacy onLegacyCoach={()=>setShowCoaching(true)}/></div>
  {showCoaching?<div className={styles.room}>
   <header className={styles.coachHeader}><h1>피드백방</h1></header>
   <Coaching legacy initialTab="student"/>
  </div>:null}
  <nav className={styles.activityLinks} aria-label="이전 교사광장 메뉴">
   {activityLinks.filter(link=>link.label!=='관리'||access.isAdmin).map(link=>
    link.href==='/home.html'||link.href==='/feedback-room.html'?<button key={link.href} type="button" aria-pressed={showCoaching===(link.href==='/feedback-room.html')} onClick={()=>setShowCoaching(link.href==='/feedback-room.html')}><ClassicIcon name={link.icon}/><span>{link.label}</span></button>
      :<Link key={link.href} href={link.href} prefetch={false}><ClassicIcon name={link.icon}/><span>{link.label}</span></Link>)}
  </nav>
 </div>;
}

function ReturnToActivities({children}:{children:ReactNode}){
 return <div className={styles.room}><Link className={styles.back} href="/home.html" prefetch={false} aria-label="내 활동으로 돌아가기">‹ 뒤로</Link>{children}</div>;
}

export default function LegacySurfaces({surface}:{surface:LegacySurface}){
 let content:ReactNode;
 switch(surface){
  case 'admin':content=<LegacyAdminHome/>;break;
  case 'activities':content=<ActivityFrame/>;break;
  case 'calendar':content=<ReturnToActivities><Calendar legacyCompact/></ReturnToActivities>;break;
  case 'plaza':content=<ReturnToActivities><Calendar/></ReturnToActivities>;break;
  case 'connect':content=<ReturnToActivities><Connect legacy/></ReturnToActivities>;break;
  case 'coaching':content=<ReturnToActivities><Coaching legacy/></ReturnToActivities>;break;
 }
 return <MemberArea standalone>{content}</MemberArea>;
}
