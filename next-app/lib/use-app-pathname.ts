'use client';
import {usePathname} from 'next/navigation';
import {appRelativePath} from '../../shared/app-path.mjs';
// 업무 화면은 기존 루트 경로로 비교하고 브라우저 주소는 설치 앱 scope 안에 둔다.
export function useAppPathname(){const path=usePathname();return path?appRelativePath(path).replace(/\/+$/,'')||'/':path;}
