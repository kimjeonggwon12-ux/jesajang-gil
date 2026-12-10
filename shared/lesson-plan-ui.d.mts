export function mountLessonPlan(root: HTMLElement, options: {
  targetId: string;
  view: 'detail' | 'room';
  word?: string;
  stage?: string;
  request: (action: string, body: Record<string, unknown>) => Promise<unknown>;
  onSaved?: (count: number) => void;
}): () => void;
