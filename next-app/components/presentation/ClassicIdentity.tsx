'use client';
import {createContext,useContext,type ReactNode} from 'react';
import Link from 'next/link';
import ClassicIcon from './ClassicIcon';
import {ClassicInstallButton} from './ClassicDeviceButtons';
type Identity={name:string;tier?:string;logout:()=>void;openAccount?:()=>void};
const Context=createContext<Identity|null>(null);
const tierIcon:Record<string,string>={'휴교사':'⚪','기타':'🙋','활동교사':'🟡','정교사':'🟢','우수교사':'🟣'};
export function ClassicIdentity({children,...identity}:Identity&{children:ReactNode}){return <Context.Provider value={identity}>{children}</Context.Provider>;}
export function useClassicIdentity(){return useContext(Context);}
export function ClassicTierBadge({tier}:{tier?:string}){
 if(!tier||!Object.hasOwn(tierIcon,tier))return null;
 return <small data-tier={tier}>{tierIcon[tier]} {tier}</small>;
}
export function ClassicAccountLink({children,className}:{children:ReactNode;className?:string}){const identity=useClassicIdentity();return identity?.openAccount?<button type="button" className={className} aria-label="내 계정" onClick={identity.openAccount}>{children}</button>:<Link prefetch={false} href="/account" className={className} aria-label="내 계정">{children}</Link>;}
export function ClassicAccountActions(){const identity=useClassicIdentity();return <span className="classic-mobile-account"><ClassicInstallButton/><button type="button" className="classic-home" aria-label="홈으로 (처음부터 다시)" onClick={()=>identity?.logout()}><ClassicIcon name="home"/></button><ClassicAccountLink className="hdr-me"><span className="classic-account-label"><b>{identity?.name}</b><ClassicTierBadge tier={identity?.tier}/></span><ClassicIcon name="account"/></ClassicAccountLink></span>;}
