'use client';

import { useEffect, useRef } from 'react';
import { mountLessonPlan } from '../../../shared/lesson-plan-ui.mjs';

type Props = {
  targetId: string;
  view: 'detail' | 'room';
  stage?: string;   // 12/2: 상담 아래 = 전도 계획(칸이 따로)
  request: (action: string, body: Record<string, unknown>) => Promise<unknown>;
  onSaved?: (count: number) => void;
};

export default function LessonPlan({ targetId, view, stage, request, onSaved }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (root.current) return mountLessonPlan(root.current, { targetId, view, stage: stage ?? '', request, onSaved });
  }, [targetId, view, stage, request, onSaved]);
  return <div ref={root}/>;
}
