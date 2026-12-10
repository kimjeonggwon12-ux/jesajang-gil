import {NextResponse,type NextRequest} from 'next/server';
import operatingAssets from '../tools/operating-static-assets.json';
// 기존 공유 주소에서 괄호까지 인코딩한 경우도 같은 정적 원본으로 연결한다.
// 확인한 공개 자료만 허용하며 로그인/업무 경로에는 적용하지 않는다.
const preservedAssetPaths = new Map(operatingAssets.files.map(({path}) => {
 const canonical = '/' + path.split('/').map(encodeURIComponent).join('/');
 const encoded = canonical.replace(/[!'()*]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase());
 return [encoded, canonical];
}));
export async function proxy(request:NextRequest){
 const canonicalAsset = preservedAssetPaths.get(request.nextUrl.pathname);
 if(canonicalAsset && canonicalAsset !== request.nextUrl.pathname){const destination=request.nextUrl.clone();destination.pathname=canonicalAsset;return NextResponse.rewrite(destination);}
 return NextResponse.next();
}
export const config={matcher:['/((?!api|_next|assets|vendor|.*\\.(?:js|css|png|webp|ico|svg|woff2|json)$).*)','/%EA%B5%90%EC%82%AC%EA%B4%91%EC%9E%A5%20%EA%B4%91%EA%B3%A0/:path*']};
