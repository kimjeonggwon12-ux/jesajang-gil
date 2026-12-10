'use client';
import {useEffect,useRef,useState} from 'react';
import {mountGospel} from '../../../shared/gospel-ui.mjs';
import {useMember} from '../MemberArea';
import {useDialogHistory} from '../../lib/use-dialog-history';
import './Gospel.css';
export default function Gospel({openCourse,showGospel}:{openCourse:(id:string)=>boolean;showGospel:()=>void}){
 const {request,session,access}=useMember(),root=useRef<HTMLDivElement>(null);
 const [message,setMessage]=useState('');
 const [layers,setLayers]=useState({gs:false,gsrel:false}),closers=useRef<Record<string,()=>void>>({}),callbacks=useRef({openCourse,showGospel});
 useEffect(()=>{callbacks.current={openCourse,showGospel};},[openCourse,showGospel]);
 useDialogHistory(()=>{setLayers(s=>({...s,gs:false}));closers.current.gs?.();},false,layers.gs);
 useDialogHistory(()=>{setLayers(s=>({...s,gsrel:false}));closers.current.gsrel?.();},false,layers.gsrel);
 useEffect(()=>{
  if(root.current)return mountGospel(root.current,{request,memberId:session.account.memberId,name:access.name,notify:setMessage,
   back:{open:(key:'gs'|'gsrel',close:()=>void)=>{closers.current[key]=close;setLayers(s=>({...s,[key]:true}));},closed:(key:'gs'|'gsrel')=>setLayers(s=>({...s,[key]:false}))},
   openCourse:(id:string)=>callbacks.current.openCourse(id),showGospel:()=>callbacks.current.showGospel()});
 },[request,session.account.memberId,access.name]);
 return <>{message?<p role="status">{message}</p>:null}<div className="gospel-host" ref={root}/></>;
}
