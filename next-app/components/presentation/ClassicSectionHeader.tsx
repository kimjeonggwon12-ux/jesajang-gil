'use client';
import {ClassicAccountActions} from './ClassicIdentity';
import ClassicIcon from './ClassicIcon';
export default function ClassicSectionHeader({title}:{title:string}){return <div className={title==='관리자'?'kko-header adm-top':'kko-header'}><h1 className="kko-title room-name"><span className="room-ic"><ClassicIcon name={title==='AI상담'?'ai':title==='관리자'?'admin':title==='연결'?'connect':'textbook'}/></span>{title}</h1>{title==='연결'?<span className="classic-connect-top-actions"><span aria-hidden="true"><ClassicIcon name="bell"/></span><ClassicAccountActions/></span>:<ClassicAccountActions/>}</div>;}
