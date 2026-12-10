import {createHash, randomUUID} from 'node:crypto';
import {clip, pickList} from './input.js';

const questionTypes = ['choice', 'multi', 'text'];
const list = (questions) => Array.isArray(questions) ? questions : [];
export const activeQuestions = (questions) => list(questions).filter((question) => question && question.retired !== true);
export const retiredQuestions = (questions) => list(questions).filter((question) => question?.retired === true);
export const attendanceSurveyRevision = (questions) => questions?.[0]?.surveyRevision ?? null;
export const describeAttendanceQuestion = ({id, label, type, options, required, retired}) =>
  ({id, label, type, options, required, ...(retired ? {retired:true} : {})});
const sameAnswerFormat = (left, right) =>
  left.type === right.type && optionSet(left) === optionSet(right);

/** 첫 정의의 짧은 내부 키로 설문 전체를 URL에 넣지 않고 동시 저장을 확인한다. */
export function reviseAttendanceQuestions(questions) {
  return questions.map(({surveyRevision, ...question}, index) => (
    index ? question : {...question, surveyRevision: randomUUID()}
  ));
}

function optionSet(question) {
  return JSON.stringify([...new Set(question.options || [])].sort());
}

function withRetired(previous, active) {
  const activeIds = new Set(active.map(({id}) => id));
  return [...active, ...list(previous).filter((question) => question && !activeIds.has(question.id)).map((question) => ({...question, retired: true}))];
}

/** A save may change the list order without changing the identity attached to an answer. */
export function editAttendanceQuestions(input, previous) {
  const editable = new Map(activeQuestions(previous).map((question) => [question.id, question]));
  const used = new Set();
  const usable = Array.isArray(input) ? input : [];
  const active = [];
  for (const [index, value] of usable.slice(0, 20).entries()) {
    const type = questionTypes.includes(String(value?.type)) ? String(value.type) : 'text';
    const question = {
      label: clip(value?.label, 120), type, required: !!value?.required,
      options: type === 'text' ? [] : pickList(value?.options, null, 20).map((option) => option.slice(0, 60)),
    };
    if (!question.label || (type !== 'text' && !question.options.length)) continue;
    const old = editable.get(value?.id);
    const keep = old && !used.has(old.id) && sameAnswerFormat(old, question);
    const id = keep ? old.id : previous === undefined ? 'q' + (index + 1) : 'q_' + randomUUID();
    used.add(id);
    active.push({id, ...question, ...(keep && old.seriesQuestionId ? {seriesQuestionId: old.seriesQuestionId} : {})});
  }
  return withRetired(previous, active);
}

/** Existing recurring occurrences can have independent local edits and old answers. */
export function inheritAttendanceQuestions(next, previousSeries, previousMeeting) {
  const template = new Map(activeQuestions(previousSeries).map((question) => [question.id, question]));
  const installed = new Map(activeQuestions(previousMeeting).map((question) => [question.seriesQuestionId || question.id, question]));
  const reserved = new Set(list(previousMeeting).filter(Boolean).map(({id}) => id));
  const nextActive = activeQuestions(next).map((question) => {
    const original = template.get(question.id);
    const local = installed.get(question.id);
    const inherited = original && local && local.label === original.label && sameAnswerFormat(local, original);
    const id = inherited ? local.id : reserved.has(question.id) ? 'q_' + randomUUID() : question.id;
    reserved.add(id);
    return {...question, id, ...(id === question.id ? {} : {seriesQuestionId: question.id})};
  });
  return withRetired(previousMeeting, nextActive);
}

export function attendanceSurveyVersion(questions) {
  const definition = (questions || []).map(({id, label, type, options, required}) => [id, label, type, options, !!required]);
  return createHash('sha256').update(JSON.stringify(definition)).digest('hex').slice(0, 20);
}

export function changedAttendanceSurvey(questions, version, answers) {
  const active = activeQuestions(questions);
  return (typeof version === 'string' && version !== attendanceSurveyVersion(active))
    || retiredQuestions(questions).some(({id}) => Object.hasOwn(answers || {}, id));
}
