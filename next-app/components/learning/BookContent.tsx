import type {ReactNode} from 'react';
import {TBX_BOOKS,TBX_REF,tbxJoin} from '../../lib/learning-content.mjs';

const inlinePattern = new RegExp(
  '(\\((?:대답\\s*듣기|대답|질문|읽기|함께\\s*읽기|잠시\\s*멈춤|판서|칠판|사진|그림|영상)[^)]{0,20}\\)|\\((?:'+TBX_BOOKS+')\\s*\\d+:\\d+[^)]{0,30}\\))',
  'g'
);
export function bookInline(text:string) {
  return text.split(inlinePattern).map((piece,index) => {
    if (index % 2 === 0) return piece;
    return <span key={index} className={TBX_REF.test(piece.slice(1))?'tbx-ref-s':'tbx-cue'}>{piece}</span>;
  });
}

export default function BookContent({text}:{text:string}) {
  const blocks:ReactNode[]=[];
  let box:{title:string;items:string[]}|null=null;
  let verses:ReactNode[]=[];

  function closeBox() {
    if (!box) return;
    blocks.push(<div className="tbx-box" key={blocks.length}>
      <div className="tbx-box-h">{box.title}</div>
      {box.items.length>0&&<ol>{box.items.map((item,i)=><li key={i}>{bookInline(item)}</li>)}</ol>}
    </div>);
    box=null;
  }
  function closeVerses() {
    if (!verses.length) return;
    blocks.push(<div className="tbx-verses" key={blocks.length}>{verses}</div>);
    verses=[];
  }

  for (const line of tbxJoin(text) as string[]) {
    if (!line) {closeBox(); closeVerses(); continue;}
    let match=line.match(/^\|\s*(.+?)\s*\|?$/);
    if (match) {
      closeBox(); closeVerses();
      box={title:match[1].replace(/\|/g,'').trim(),items:[]};
      continue;
    }
    if (box&&(match=line.match(/^\d+[.)]\s*(.+)/))) {box.items.push(match[1]);continue;}
    closeBox();
    if ((match=line.match(/^[⚫•▪]\s*(.+)/))) {
      const body=match[1].trim(),ref=body.match(TBX_REF)?.[0];
      verses.push(<div className="tbx-verse" key={verses.length}>
        {ref?<span className="tbx-ref">{ref.replace(/\s+/g,' ')}</span>:<span className="tbx-dot">•</span>}
        <span>{bookInline(ref?body.slice(ref.length).trim():body)}</span>
      </div>);
      continue;
    }
    closeVerses();
    const key=blocks.length;
    if ((match=line.match(/^제목\s*:\s*(.+)/))) blocks.push(<h3 className="tbx-title" key={key}>{match[1]}</h3>);
    else if ((match=line.match(/^●\s*(.+)/))) blocks.push(<h4 className="tbx-sec" key={key}>{match[1]}</h4>);
    else if ((match=line.match(/^(\d+)\.\s*(.+)/))&&match[2].length<=70) blocks.push(
      <h4 className="tbx-h" key={key}><b>{match[1]}</b><span>{bookInline(match[2])}</span></h4>
    );
    else if ((match=line.match(/^(\d+)\)\s*(.+)/))&&match[2].length<=70) blocks.push(
      <h5 className="tbx-h2" key={key}><b>{match[1]})</b> {bookInline(match[2])}</h5>
    );
    else if ((match=line.match(TBX_REF))&&line.length>match[0].length+4) blocks.push(
      <blockquote className="tbx-quote" key={key}><span className="tbx-ref">{match[0].replace(/\s+/g,' ')}</span>{bookInline(line.slice(match[0].length).trim())}</blockquote>
    );
    else blocks.push(<p className="tbx-p" key={key}>{bookInline(line)}</p>);
  }
  closeBox(); closeVerses();
  return <div className="tbx">{blocks}</div>;
}
