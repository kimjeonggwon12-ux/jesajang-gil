'use client';
import {useEffect,useState} from 'react';
import {HOST_TARGET,startHostHandoff} from '../../../shared/host-handoff.mjs';
export default function HostMigration(){const[error,setError]=useState('');useEffect(()=>{try{startHostHandoff(window,HOST_TARGET);}catch{setError('이 기기의 저장 공간을 확인해 주세요. 로그인 정보와 임시 저장은 이전 사이트에 남아 있어요.');}},[]);return <main style={{maxWidth:640,margin:'15vh auto',padding:24}}><h1>교사광장으로 이동하고 있어요</h1><p role={error?'alert':undefined}>{error||'이 기기의 로그인 정보와 임시 저장을 이어받고 있어요.'}</p>{error?<button onClick={()=>location.reload()}>다시 확인</button>:null}</main>;}
