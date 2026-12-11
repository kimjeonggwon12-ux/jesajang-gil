import {Suspense} from 'react';
import Library from '../../../components/learning/Library';
export default function Page(){return <Suspense fallback={<p role="status">교재를 여는 중이에요.</p>}><Library/></Suspense>;}
