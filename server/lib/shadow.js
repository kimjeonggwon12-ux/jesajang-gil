import {privatePolicyIds} from './private-policy.js';
// 12/8(사용자): 이상한 글을 자주 올리는 교사 — 글은 저장되지만 본인 화면에만 보인다(본인은 모름). 풀려면 번호를 지운다.
import { normId } from './util.js';
const SHADOW = new Set(privatePolicyIds('hiddenAuthorNids'));
/** 이 글쓴이의 글을 viewer 에게서 숨기나 */
export const hiddenFrom = (authorId, viewerId) => SHADOW.has(normId(authorId)) && normId(authorId) !== normId(viewerId);
