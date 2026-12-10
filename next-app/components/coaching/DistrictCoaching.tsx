'use client';
import {useMember} from '../MemberArea';
import {districtCoachingData} from '../../lib/district-coaching';
import {resultText} from '../../lib/coaching';
import type {roleBreakdown} from '../../lib/status';
import AdminAnalysisCard from './AdminAnalysisCard';

export default function DistrictCoaching({dept,breakdown}:{dept:string;breakdown:ReturnType<typeof roleBreakdown>;sample?:boolean}){
  const {request}=useMember();
  async function analyze(){
    const data=districtCoachingData(dept,'전체',breakdown);
    const response=await request<{text:string}>('analyzeDistrictData',{data});
    return resultText(response.text);
  }
  return <AdminAnalysisCard district generate={analyze}/>;
}
