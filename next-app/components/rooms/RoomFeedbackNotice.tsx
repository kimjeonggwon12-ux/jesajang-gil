'use client';
import {appStorage} from '../../../shared/app-path.mjs';

import {useEffect, useState} from 'react';
import type {RoomRow} from '../../lib/rooms';
import {Modal} from '../Ui';
import {afterCurrentDialogCloses} from '../../lib/use-dialog-history';
import styles from './RoomFeedbackNotice.module.css';

export default function RoomFeedbackNotice({rooms, onOpen}: {rooms?: RoomRow[]; onOpen: (id: string) => void}) {
  const [unread, setUnread] = useState<RoomRow[]>([]);

  useEffect(() => {
    const rows = (rooms ?? []).filter(room => room.fbUnread > 0);
    if (!rows.length) return;
    const signature = rows.map(room => room.id + ':' + room.fbLast).join(',');
    try {
      if (appStorage(sessionStorage).getItem('tr_fb_seen') === signature) return;
      appStorage(sessionStorage).setItem('tr_fb_seen', signature);
    } catch {
      // A와 마찬가지로 브라우저 저장소를 쓸 수 없어도 알림은 보여 준다.
    }
    setUnread(rows);
  }, [rooms]);

  if (!unread.length) return null;
  return <Modal variant="sheet" title="개강 피드백이 도착했어요" onClose={() => setUnread([])}>
    <div className={styles.symbol} aria-hidden="true">📣</div>
    <p className={styles.title}>개강 피드백이 도착했어요</p>
    <p className={styles.message}>관리자님이 섭외자 피드백방에 피드백을 남겼어요.<br/><b>꼭 확인하고</b> 다음 교육에 반영해 주세요.</p>
    {unread.map(room => <button type="button" className={styles.room} key={room.id} onClick={() => {
      afterCurrentDialogCloses(() => onOpen(room.id));setUnread([]);
    }}>
      <b>{room.name} <span>({room.stage})</span><small>새 피드백 {room.fbUnread}개</small></b><i>피드백 보기 ›</i>
    </button>)}
    <button type="button" className="kko-btn-outline" onClick={() => setUnread([])}>나중에 볼게요</button>
  </Modal>;
}
