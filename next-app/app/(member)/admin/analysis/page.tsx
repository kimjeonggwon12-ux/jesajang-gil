import {redirect} from 'next/navigation';
import OrgAnalysis from '../../../../components/coaching/OrgAnalysis';

export default async function OrgAnalysisPage({searchParams}:{searchParams:Promise<{view?:string|string[]}>}){
 if((await searchParams).view==='analysis')return <OrgAnalysis/>;
 redirect('/admin');
}
