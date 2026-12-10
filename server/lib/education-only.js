import { db, run } from './db.js';

export async function educationOnlyRows(nid) {
  return run(db().from('edu_roster').select('member_id,name,dept')
    .eq('roster_key', '목요사명자').eq('nid', nid));
}
