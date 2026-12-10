import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {callApi as nextCallApi,SessionExpired} from '../next-app/lib/api.ts';
import {acceptPinSession} from '../next-app/lib/account-settings.ts';
import {loadSession,saveSession} from '../next-app/lib/session.ts';

// Screens execute real callbacks with synthetic input, storage, and API responses.
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html = read('app.html');
const login = read('next-app/components/LoginForm.tsx');
const settings = read('next-app/components/AccountSettings.tsx');
const member = read('next-app/components/MemberArea.tsx');
const room = read('next-app/components/rooms/RoomArea.tsx');
const scope = read('next-app/lib/use-member-session.ts');
const identity = {memberId:'9900000000123',name:'가상 교사',dept:'청년회'};
const oldPin = '674920', newPin = '827460', phone = '01000000123', recoveryCode = '2345-6789-ABCD-EFGH';
const blankPhoneError = '부서·이름·고유번호·휴대전화 번호를 확인해 주세요.';
const changeError = '현재 PIN이 일치하지 않아요.';
const legacyWork = {pathname:'/app.html',hash:'#activity'};
const nextWork = {pathname:'/activities',search:'?tab=people'};

function segment(source,start,end) {
  const from = source.indexOf(start), to = source.indexOf(end,from+start.length);
  assert.ok(from>=0 && to>from,`missing source segment: ${start}`);
  return source.slice(from,to);
}
function token(version) {
  const claims = Buffer.from(JSON.stringify({v:3,exp:Math.floor(Date.now()/1000)+300})).toString('base64url');
  return `m${identity.memberId}.${claims}.test-${version}`;
}
function store() {
  const data = new Map();
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)};
}
class Input {
  constructor(value='') {this.value=value;}
  disabled = false;
  style = {};
  classes = new Set();
  classList = {add:className=>this.classes.add(className),remove:className=>this.classes.delete(className)};
}
const response = body => new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
const nextTurn = () => new Promise(setImmediate);
const authCode = segment(html,"    const PD_TK =","    function toast(");
const rememberCode = segment(html,"    const PD_PIN_KEY =","    function pinCover(");

function legacyScreen(location={pathname:'/app.html',hash:''}) {
  const inputs = new Map(), calls = [], messages = [], timers = [], savedRoutes = [];
  const field = id => {
    if(!inputs.has(id))inputs.set(id,new Input());
    return inputs.get(id);
  };
  for(const [name,value] of Object.entries({memberId:identity.memberId,name:identity.name,pdDept:identity.dept}))field(name).value=value;
  field('pdPinOnly').hidden=true;
  const handlers = new Map();
  const screen = vm.createContext({
    App:{PROXY_URL:'/api',memberId:identity.memberId},PD_KEY:'podo_member',OWNER_ID:'',
    window:{addEventListener(){},dispatchEvent(){}},document:{getElementById:field,addEventListener(){}},
    Event,atob,localStorage:store(),sessionStorage:store(),location:{...location},
    fetch:async(_url,options)=>{
      const payload=JSON.parse(options.body);
      calls.push(payload);
      assert.ok(handlers.has(payload.action),payload.action);
      return response(await handlers.get(payload.action)(payload));
    },
    pdShowPin:()=>{field('pdPinField').style.display='';},
    pdSetPinOnly:value=>{field('pdPinOnly').hidden=!value;},
    pdFixId:value=>value,pdLoginMsg:value=>messages.push(value),
    pdEnter:(...args)=>savedRoutes.push(args),
    setTimeout:callback=>timers.push(callback),clearTimeout(){},
  });
  vm.runInContext(authCode+rememberCode,screen);
  const run = code => vm.runInContext(code,screen);
  return {screen,run,field,handlers,calls,messages,savedRoutes,flush:()=>{while(timers.length)timers.shift()();}};
}

test('HTML 최초 등록·복구 실제 버튼은 빈 연락처 오류를 보존하고 성공한 계정으로 입장한다',async()=>{
  for(const mode of ['register','recover']) {
    const ui=legacyScreen();
    ui.run(segment(html,'    function pdSave(','    function pdClearSaved(')+
      segment(html,'    function pdEnterWithSpinner(','    function pdShowPin('));
    const action=mode==='register'?'registerPin':'recoverPin';
    ui.handlers.set('verifyLogin',()=>({error:'계정 확인이 필요해요.',[mode==='register'?'needsRegistration':'needsRecovery']:true}));
    ui.run('startSession()');
    await nextTurn();
    assert.equal(ui.field('pdEnterBtn').textContent,mode==='register'?'PIN 등록하고 입장':'PIN 복구하고 입장');
    assert.equal(ui.field('pdEnroll').style.display,'');
    const input = mode==='register'?'pdPhone':'pdRecovery';
    ui.field(input).value=mode==='register'?'':'기존 복구 입력';
    ui.field('pdNewPin').value=ui.field('pdNewPin2').value=newPin;
    const pairingError=mode==='register'?blankPhoneError:'복구 코드를 확인해 주세요.';
    ui.handlers.set(action,()=>({error:pairingError}));
    ui.run('startSession()');
    await nextTurn();
    assert.equal(ui.calls.at(-1)[mode==='register'?'phone':'code'],ui.field(input).value);
    assert.equal(ui.messages.at(-1),pairingError);
    assert.equal(ui.field('pdEnroll').style.display,'');
    assert.equal(ui.field('pdEnterBtn').style.display,'');
    assert.equal(ui.field('memberId').disabled,false);
    assert.equal(ui.field('name').disabled,false);
    assert.equal(ui.field('pdNewPin').value,newPin);
    assert.equal(ui.field('pdNewPin2').value,newPin);
    assert.equal(ui.screen.localStorage.getItem('pd_tk_v1'),null);
    assert.equal(ui.savedRoutes.length,0);

    const cancel=html.match(/onclick="(pdChooseAuth\('login'\))">PIN으로 입장/);
    const callCount=ui.calls.length;
    ui.run(cancel[1]);
    assert.equal(ui.calls.length,callCount);
    assert.equal(ui.field('pdEnroll').style.display,'none');
    assert.equal(ui.field('memberId').value,identity.memberId);
    assert.equal(ui.field('name').value,identity.name);
    assert.equal(ui.field('pdDept').value,identity.dept);
    assert.equal(ui.field('pdNewPin').value,'');
    assert.equal(ui.field('pdRecovery').value,'');

    ui.run('startSession()');
    await nextTurn();
    const newValue=mode==='register'?phone:recoveryCode;
    ui.field(input).value=newValue;
    ui.field('pdNewPin').value=ui.field('pdNewPin2').value=newPin;
    const nextToken=token(mode);
    ui.handlers.set(action,()=>({ok:true,token:nextToken,pinVer:'v1'}));
    ui.run('startSession()');
    await nextTurn();
    assert.deepEqual(ui.calls.at(-1),{action,...identity,pin:newPin,[mode==='register'?'phone':'code']:newValue});
    assert.equal(ui.screen.localStorage.getItem('pd_tk_v1'),nextToken);
    assert.deepEqual(JSON.parse(ui.screen.localStorage.getItem('podo_member')),{...identity,guest:false});
    assert.deepEqual(JSON.parse(ui.screen.localStorage.getItem('podo_pin')),{id:identity.memberId,ver:'v1'});
    ui.flush();
    assert.deepEqual(ui.savedRoutes,[[identity.memberId,identity.name]]);
  }
});

function nextStorage(t) {
  const previous = Object.fromEntries(['localStorage','sessionStorage','fetch','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  t.after(()=>{
    for(const [key,descriptor] of Object.entries(previous)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
  globalThis.localStorage=store();
  globalThis.sessionStorage=store();
}

test('Next 최초 등록·복구 실제 submit은 오류 입력을 보존하고 저장된 계정을 로그인 콜백으로 넘긴다',async t=>{
  nextStorage(t);
  for(const mode of ['register','recover']) {
    for(const key of ['pd_tk_v1','podo_member','podo_pin'])localStorage.removeItem(key);
    const inputs=Object.fromEntries(Object.entries({...identity,pin:'',confirmPin:'',phone:'',code:''}).map(([key,value])=>[key,new Input(value)]));
    const form={elements:{namedItem:key=>inputs[key]}};
    const calls=[],destinations=[],messages=[],busy=[];
    const action=mode==='register'?'registerPin':'recoverPin';
    const callback=segment(member,'onLogin={value=>','}/>').slice('onLogin={'.length);
    const ui=vm.createContext({
      mode:'login',pinOnly:false,onAttendance:undefined,inviteCode:'',allowEducationOnly:false,
      pending:{current:false},form:{current:form},
      HTMLInputElement:Input,FormData:class{get(key){return inputs[key]?.value;}},
      callApi:nextCallApi, saveSession,
      setMode:value=>{ui.mode=value;},setMessage:value=>messages.push(value),setBusy:value=>busy.push(value),
      changeSession:value=>destinations.push(value),event:{preventDefault(){},currentTarget:form},
    });
    const source=segment(login,'  function choose(next:Mode)','  return <div');
    vm.runInContext(stripTypeScriptTypes(source)+`\nconst onLogin=${callback};`,ui);
    let reply={error:'계정 확인이 필요해요.',[mode==='register'?'needsRegistration':'needsRecovery']:true};
    globalThis.fetch=async(_url,options)=>{calls.push(JSON.parse(options.body));return response(reply);};
    await vm.runInContext('submit(event)',ui);
    assert.equal(ui.mode,mode);
    inputs.pin.value=inputs.confirmPin.value=newPin;
    const input=mode==='register'?'phone':'code';
    inputs[input].value=mode==='register'?'':'기존 복구 입력';
    reply={error:mode==='register'?blankPhoneError:'복구 코드를 확인해 주세요.'};
    await vm.runInContext('submit(event)',ui);
    assert.equal(messages.at(-1),reply.error);
    assert.equal(calls.at(-1)[input],inputs[input].value);
    assert.equal(ui.mode,mode);
    assert.equal(busy.at(-1),false);
    assert.equal(inputs.pin.value,newPin);
    assert.equal(inputs.confirmPin.value,newPin);
    assert.equal(destinations.length,0);
    assert.equal(loadSession(),null);

    assert.match(login,/onClick=\{\(\)=>\{choose\(value\);if\(value==='login'\)setPinRequested\(true\);\}\}/);
    const callCount=calls.length;
    vm.runInContext("choose('login')",ui);
    assert.equal(calls.length,callCount);
    assert.equal(ui.mode,'login');
    for(const key of ['name','memberId','dept'])assert.equal(inputs[key].value,identity[key]);
    for(const key of ['pin','confirmPin','code'])assert.equal(inputs[key].value,'');

    reply={error:'계정 확인이 필요해요.',[mode==='register'?'needsRegistration':'needsRecovery']:true};
    await vm.runInContext('submit(event)',ui);
    inputs.pin.value=inputs.confirmPin.value=newPin;
    inputs[input].value=mode==='register'?phone:recoveryCode;
    reply={ok:true,token:token(mode),name:identity.name,pinVer:'v1'};
    await vm.runInContext('submit(event)',ui);
    assert.deepEqual(calls.at(-1),{action,...identity,pin:newPin,[input]:inputs[input].value});
    assert.equal(busy.at(-1),false);
    assert.deepEqual(destinations, [{account:{...identity,guest:false},token:reply.token}]);
    assert.deepEqual(loadSession(),destinations[0]);
    assert.equal(sessionStorage.getItem('pd_in'),'1');
    assert.deepEqual(JSON.parse(localStorage.getItem('podo_pin')),{id:identity.memberId,ver:'v1'});
  }
});

test('HTML 계정 PIN 변경은 오류·취소 뒤 업무 화면을 유지하고 성공한 세션으로만 돌아간다',async()=>{
  const ui=legacyScreen(legacyWork), oldToken=token('old'), newToken=token('new');
  let sheet='', notice='';
  Object.assign(ui.screen,{openSheet:value=>{sheet=value;},closeSheet:()=>{sheet='';},toast:value=>{notice=value;}});
  ui.run(segment(html,'    async function pinOpenSettings()','    /** 등록 번호로 연락해'));
  ui.screen.localStorage.setItem('pd_tk_v1',oldToken);
  ui.run("pdRenderedToken=pdTokenNow(); pinRemember(App.memberId,'v1')");
  ui.handlers.set('pinStatus',()=>({hasPin:true}));
  ui.handlers.set('setPin',()=>({error:changeError}));
  const open=async()=>{
    await ui.run('pinOpenSettings()');
    assert.match(sheet,/핀번호 바꾸기/);
    for(const [key,value] of Object.entries({pinOld:oldPin,pinNew:newPin,pinNew2:newPin}))ui.field(key).value=value;
  };
  await open();
  await ui.field('pinSave').onclick();
  assert.equal(ui.field('pinSetErr').textContent,changeError);
  assert.match(sheet,/핀번호 바꾸기/);
  assert.deepEqual(['pinOld','pinNew','pinNew2'].map(key=>ui.field(key).value),[oldPin,newPin,newPin]);
  assert.deepEqual(ui.calls.at(-1),{action:'setPin',memberId:identity.memberId,pin:newPin,oldPin,_tk:oldToken});
  assert.equal(ui.screen.localStorage.getItem('pd_tk_v1'),oldToken);
  assert.equal(notice,'');
  const count=ui.calls.length;
  ui.run(sheet.match(/onclick="([^"]+)">닫기/)[1]);
  assert.equal(ui.calls.length,count);
  assert.equal(sheet,'');
  assert.deepEqual(ui.screen.location,legacyWork);

  let finishRead;
  ui.handlers.set('getRoster',()=>new Promise(resolve=>{finishRead=resolve;}));
  const previous=ui.run("callApi({action:'getRoster'})");
  await open();
  ui.handlers.set('setPin',()=>({ok:true,token:newToken,ver:'v2'}));
  await ui.field('pinSave').onclick();
  assert.equal(sheet,'');
  assert.equal(notice,'핀번호를 바꿨어요.');
  assert.deepEqual(ui.screen.location,legacyWork);
  assert.equal(ui.screen.localStorage.getItem('pd_tk_v1'),newToken);
  assert.equal(ui.run('pdRenderedToken'),newToken);
  assert.deepEqual(JSON.parse(ui.screen.localStorage.getItem('podo_pin')),{id:identity.memberId,ver:'v2'});
  finishRead({rows:['가상 이전 세션 자료']});
  assert.deepEqual(JSON.parse(JSON.stringify(await previous)),{error:'로그인 상태가 바뀌었어요. 화면을 다시 열어 주세요.'});
});

test('Next 계정 PIN 변경은 실제 설정·회원 콜백을 통해 성공 시 같은 주소로 닫고 늦은 세션은 표시하지 않는다',async t=>{
  nextStorage(t);
  const oldToken=token('old'), newToken=token('new'), calls=[];
  const initial=saveSession(oldToken,identity,'v1');
  let reply={error:changeError}, finishOld;
  globalThis.fetch=async(_url,options)=>{
    calls.push(JSON.parse(options.body));
    const result=await reply;
    return result instanceof Response?result:response(result);
  };
  const notices=[],renewed=[],errors=[],busy=[],views=[];
  let sheetOpen=true;
  const ui=vm.createContext({
    Error,TypeError,SessionExpired,acceptPinSession,loadSession,callApi:nextCallApi,session:initial,useCallback:fn=>fn,
    oldPin,pin:newPin,confirm:newPin,pending:{current:false},location:{...nextWork},
    logout:()=>assert.fail('정상 PIN 변경은 로그아웃하지 않는다'),
    renewSession:(_expected,value)=>renewed.push(value),setNotice:value=>notices.push(value),
    setView:value=>views.push(value),onClose:()=>{sheetOpen=false;},
    setError:value=>errors.push(value),setBusy:value=>busy.push(value),
  });
  const source=segment(scope,'export function requireCurrentSession','export function sameMemberAccess').replace('export ','')+
    segment(member,'  const request=','  const query=')+
    member.split('\n').find(line=>line.includes('const onRenewed='))+'\n'+
    member.split('\n').find(line=>line.includes('const renewPinSession='))+
    segment(settings,' const closeChild=',' return <>{onClose?')+
    segment(settings,' async function submit(event:FormEvent)',' return <Modal title="핀번호 바꾸기"');
  assert.match(settings,/<PinSettings onClose=\{closeChild\} onSaved=\{closeChild\}/);
  assert.match(settings,/onClick=\{onClose\}>닫기<\/button>/);
  vm.runInContext(stripTypeScriptTypes(source)+'\nconst onSaved=closeChild;',ui);
  const submit=()=>vm.runInContext('submit({preventDefault(){}})',ui);
  await submit();
  assert.equal(sheetOpen,true);
  assert.equal(errors.at(-1),changeError);
  assert.deepEqual([ui.oldPin,ui.pin,ui.confirm],[oldPin,newPin,newPin]);
  assert.deepEqual(calls.at(-1),{action:'setPin',oldPin,pin:newPin,_tk:oldToken});
  assert.deepEqual(loadSession(),initial);
  assert.equal(notices.length,0);
  assert.equal(busy.at(-1),false);
  vm.runInContext('closeChild()',ui);
  assert.equal(sheetOpen,false);
  assert.equal(calls.length,1);
  assert.deepEqual(ui.location,nextWork);

  // The newer response applies first. The old component callback can only
  // clean up its own sheet and cannot renew or show a second success.
  sheetOpen=true;
  let finishRead;
  reply=new Promise(resolve=>{finishRead=resolve;});
  const previousRead=vm.runInContext("request('getRoster')",ui);
  reply=new Promise(resolve=>{finishOld=resolve;});
  const previous=submit();
  reply={ok:true,token:newToken,ver:'v2'};
  // Complete the concurrent change in a second mounted settings sheet.
  vm.runInContext(stripTypeScriptTypes(segment(settings,' async function submit(event:FormEvent)',' return <Modal title="핀번호 바꾸기"').replace('function submit(','function submitOther('))
    .replaceAll('pending.current','otherPending.current'),ui);
  ui.otherPending={current:false};
  await vm.runInContext('submitOther({preventDefault(){}})',ui);
  assert.equal(sheetOpen,false);
  assert.equal(views.at(-1),null);
  assert.deepEqual(ui.location,nextWork);
  assert.deepEqual(notices,['핀번호를 바꿨어요.']);
  assert.deepEqual(loadSession(),renewed[0]);
  assert.equal(loadSession().token,newToken);
  assert.deepEqual(JSON.parse(localStorage.getItem('podo_pin')),{id:identity.memberId,ver:'v2'});
  finishOld({ok:true,token:token('obsolete'),ver:'stale'});
  await previous;
  finishRead(new Response(JSON.stringify({auth:false,error:'가상 이전 세션 거절'}),{status:401,headers:{'Content-Type':'application/json'}}));
  await assert.rejects(previousRead,/로그인 상태가 바뀌었어요/);
  assert.equal(renewed.length,1);
  assert.deepEqual(notices,['핀번호를 바꿨어요.']);
  assert.equal(loadSession().token,newToken);
});

test('Next 회원·피드백방의 실제 부모 엘리먼트 키는 자체 PIN 변경만 기존 작업 상태에 연결한다',t=>{
  nextStorage(t);
  const require=createRequire(new URL('../next-app/package.json',import.meta.url));
  const babel=require('next/dist/compiled/babel/core');
  const react=require('react/jsx-runtime');
  const compile=(source,filename)=>babel.transformSync(source,{
    filename,babelrc:false,configFile:false,
    presets:[require('next/dist/compiled/babel/preset-typescript').default,
      [require('next/dist/compiled/babel/preset-react').default,{runtime:'classic',pragma:'element',pragmaFrag:'fragment'}]],
  }).code;
  for(const name of ['MemberArea','RoomArea']){
    const records=[],effects=[],listeners=new Map();
    let cursor=0;
    const same=(a,b)=>a?.length===b?.length&&a?.every((value,index)=>Object.is(value,b[index]));
    const hooks={
      useState(initial){
        const index=cursor++;
        if(!records[index])records[index]={value:initial,set(value){const slot=records[index];slot.value=typeof value==='function'?value(slot.value):value;}};
        return [records[index].value,records[index].set];
      },
      useRef(initial){return hooks.useState({current:initial})[0];},
      useCallback(callback,deps){
        const index=cursor++;
        if(!same(records[index]?.deps,deps))records[index]={deps,callback};
        return records[index].callback;
      },
      useEffect(effect,deps){
        const index=cursor++;
        if(same(records[index]?.deps,deps))return;
        const previous=records[index];records[index]={deps};
        effects.push(()=>{previous?.cleanup?.();records[index].cleanup=effect();});
      },
    };
    const url='http://localhost'+(name==='RoomArea'?'/rooms?target=example':'/connect');
    globalThis.window={
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
      removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
      dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);},
    };
    const c=vm.createContext({
      ...hooks,loadSession,URL,window,location:{href:url},TOKEN_KEY:'pd_tk_v1',MEMBER_KEY:'podo_member',
      cleanRoomCode:value=>value,element:(type,config,children)=>{
        const {key,...props}=config??{};
        return react.jsx(type,{...props,children},key);
      },
      fragment:react.Fragment,VerifiedArea:()=>null,SignedIn:()=>null,Rooms:()=>null,LoginForm:()=>null,Loading:()=>null,
    });
    const root=name==='MemberArea'?member.slice(member.indexOf('export default function MemberArea')):room.slice(room.indexOf('export default function RoomArea'));
    const sessionHook=segment(scope,'export function useMemberSession()','export function requireCurrentSession').replace('export ','');
    vm.runInContext(compile(sessionHook+root.replace('export default ','')+`\nrenderRoot=${name};`,'pin-flow.tsx').replace('renderRoot =','globalThis.renderRoot ='),c);
    const render=()=>{
      cursor=0;
      const view=c.renderRoot({children:'업무 화면'});
      while(effects.length)effects.shift()();
      return view;
    };
    saveSession(token(name+'-start'),identity,'v1');
    render();
    let child=render();
    const originalView=child.key;
    assert.equal(child.props.session.token,originalView);
    for(const version of ['v2','v3']){
      const expected=child.props.session;
      const next=acceptPinSession(expected,{ok:true,token:token(name+version),ver:version},session=>child.props.onRenewed(expected,session));
      child=render();
      assert.equal(child.props.session.token,next.token);
      assert.equal(child.key,originalView);
      assert.equal(child.props.notice??child.props.pinNotice,'핀번호를 바꿨어요.');
      assert.equal(acceptPinSession(expected,{ok:true,token:token('late'),ver:'late'},()=>assert.fail('old callback must not run')),null);
      assert.equal(render().key,originalView);
    }
    const toastMarkup=(name==='MemberArea'?member:room).match(/<AppToast message=\{[^}]+\} onDismiss=\{[^}]+\}\/>/)[0];
    Object.assign(c,{notice:child.props.notice,pinNotice:child.props.pinNotice,AppToast:()=>null,dismissNotice(){},dismissPinNotice(){}});
    const showToast=vm.runInContext(compile(`verifying=>${toastMarkup}`,'pin-toast.tsx'),c);
    assert.equal(showToast(true).props.message,'');
    assert.equal(showToast(false).props.message,'핀번호를 바꿨어요.');
    child.props.resetSessionView(child.props.session.token);
    assert.equal(render().key,child.props.session.token);
    const changed=saveSession(token(name+'-other-tab'),identity,'external');
    window.dispatchEvent({type:'storage',key:'pd_tk_v1'});
    assert.equal(render().key,changed.token);
    assert.notEqual(changed.token,originalView);
    const other={...identity,memberId:'9900000000124'};
    const anotherToken=token(name+'-other-account').replace(identity.memberId,other.memberId);
    saveSession(anotherToken,other,'other');
    window.dispatchEvent({type:'storage',key:'pd_tk_v1'});
    child=render();
    assert.equal(child.key,anotherToken);
    assert.equal(child.props.session.account.memberId,other.memberId);
  }
});

test('실제 회원·피드백방 checkAdmin 효과는 권한 결과 확정까지 대기하고 같은 범위에서만 화면을 유지한다',async()=>{
  for(const standalone of [false,true]){
    const code=standalone
      ?segment(room,'  useEffect(()=>{\n    if(session.account.guest','  const refreshAccess=')
      :segment(member,'  useEffect(()=>{\n    if(eduOnly','  const renewPinSession=');
    const accepted=[],reset=[],errors=[],requests=[];
    let effect,cleanup,currentToken='new';
    const verify=action=>{
      assert.equal(action,'checkAdmin');
      return new Promise((resolve,reject)=>requests.push({resolve,reject}));
    };
    const access={scopeRevision:'scope-1',permissions:{canManageCourses:true}};
    const ui=vm.createContext({
      session:{token:'new',account:{guest:false}},verified:{token:'old',access},verifying:true,eduOnly:false,attempt:0,
      useEffect:value=>{effect=value;},readApi:verify,query:verify,loadSession:()=>({token:currentToken}),SessionExpired,
      setError:value=>errors.push(value),setAccessError:value=>errors.push(value),setAccessReady(){},
      setVerified:value=>accepted.push(value),resetSessionView:value=>reset.push(value),
      logout:()=>assert.fail('일시적 조회 장애는 로그아웃으로 처리하지 않는다'),
    });
    vm.runInContext(stripTypeScriptTypes(scope.slice(scope.indexOf('export function sameMemberAccess')).replace('export ',''))+stripTypeScriptTypes(code),ui);
    const start=()=>{cleanup?.();cleanup=effect();return requests.at(-1);};
    const first=start();
    assert.equal(accepted.length,0);
    first.reject(Object.assign(Error('가상 권한 조회 지연'),{status:503}));
    await nextTurn();
    assert.equal(errors.at(-1),'가상 권한 조회 지연');
    assert.equal(accepted.length,0);
    assert.equal(reset.length,0);
    start().resolve({scopeRevision:'scope-1',permissions:{canManageCourses:true}});
    await nextTurn();
    assert.equal(accepted.at(-1).token,'new');
    assert.equal(reset.length,0);

    for(const revision of ['scope-2',undefined]){
      start().resolve({scopeRevision:revision,permissions:{canManageCourses:true}});
      await nextTurn();
      assert.equal(accepted.length,1);
      assert.equal(reset.at(-1),'new');
    }
    assert.equal(reset.length,2);
    const obsolete=start();
    currentToken='other';
    obsolete.resolve(access);
    await nextTurn();
    assert.equal(accepted.length,1);
    assert.equal(reset.length,2);
  }
});

test('실제 표준·피드백방 조회는 PIN 세션 교체 즉시 이전 목록과 오류를 가린다',async()=>{
  const querySource=read('next-app/lib/use-query.ts');
  for(const standalone of [false,true]){
    const name=standalone?'useRoomQuery':'useQuery';
    const hook=standalone?segment(room,'export function useRoomQuery','function RoomAdminFrame'):querySource.slice(querySource.indexOf('export function useQuery'));
    let cursor=0,effect;
    const states=[],requests=[];
    const query=(action,body)=>new Promise((resolve,reject)=>requests.push({action,body,resolve,reject}));
    const values={session:{token:'first'},query};
    const ui=vm.createContext({
      useState(initial){
        const index=cursor++;
        if(!states[index])states[index]={value:initial};
        const state=states[index];
        return [state.value,next=>{state.value=typeof next==='function'?next(state.value):next;}];
      },
      useCallback:callback=>callback,useEffect:callback=>{effect=callback;},
      useMember:()=>values,useRoomSession:()=>values,
    });
    const render=()=>{
      cursor=0;
      return vm.runInContext(`${name}('getRoster',{keyword:'가상 검색'})`,ui);
    };
    vm.runInContext(stripTypeScriptTypes(hook.replace('export ','')),ui);
    assert.equal(render().loading,true);
    let cleanup=effect();
    requests.at(-1).resolve({rows:['가상 첫 범위']});
    await nextTurn();
    assert.equal(render().data.rows[0],'가상 첫 범위');
    values.session={token:'second'};
    const pending=render();
    assert.equal(pending.data,null);
    assert.equal(pending.error,'');
    assert.equal(pending.loading,true);
    cleanup();
    cleanup=effect();
    assert.equal(requests.at(-1).body.keyword,'가상 검색');
    const previous=requests.at(-1);
    values.session={token:'third'};
    assert.equal(render().data,null);
    cleanup();
    cleanup=effect();
    previous.reject(Error('가상 예전 범위 오류'));
    await nextTurn();
    assert.equal(render().error,'');
    requests.at(-1).resolve({rows:['가상 새 범위']});
    await nextTurn();
    assert.equal(render().data.rows[0],'가상 새 범위');
    cleanup();
  }
});
