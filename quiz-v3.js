'use strict';
const role=document.body.dataset.role, root=document.getElementById('content'), tag=document.getElementById('tag'), feedback=document.getElementById('feedback');
const API='https://xedgnpkbojumxnyftpbd.supabase.co/functions/v1/quiz-tournament';
const colors=['#aff975','#67dfc4','#ffcb79','#bab5ff'];
const format=['','Полосы','Кольцо','Столбцы'];
let state, busy=false, loading=false, prev='', key='', voter='', fail=0, batchId=0;
const draft={surname:'',name:'',consent:false};
if(role!=='guest'){
  try{
    const hit=location.hash.match(/^#([A-Za-z0-9_-]{32,100})$/);
    if(hit){key=hit[1];history.replaceState(null,'',location.pathname);sessionStorage.setItem('trial-quiz-host',key);}
    if(!key)key=sessionStorage.getItem('trial-quiz-host')||'';
  }catch{}
  const screen=document.getElementById('open-screen');if(screen&&key)screen.href='./screen.html#'+key;
}
if(role==='guest'){
  try{voter=localStorage.getItem('trial-quiz-v2')||crypto.randomUUID();localStorage.setItem('trial-quiz-v2',voter);}
  catch{voter=crypto.randomUUID();}
}
function el(tag,txt='',cls=''){const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;}
function button(txt,fn,primary=false){const e=el('button',txt,'act'+(primary?' next':''));e.type='button';e.addEventListener('click',fn);return e;}
async function call(action,data){
 const r=await fetch(API,{method:'POST',headers:{'content-type':'application/json'},cache:'no-store',credentials:'omit',
   body:JSON.stringify({action,view:role,...(key?{key}:{}),...(voter?{voter}:{}),...data}),signal:AbortSignal.timeout(10000)});
 const reply=await r.json();if(!r.ok||reply.error)throw Error(reply.error||'Нет связи с викториной.');return reply;
}
function registration(){
 const section=el('section','','form-wrap');
 section.append(el('h1','Представьтесь'),el('p','Это пробный прогон. Для теста можно использовать вымышленные фамилию и имя.'));
 const form=el('form');
 for(const [field,title] of [['surname','Фамилия'],['name','Имя']]){
   const label=el('label',title), input=el('input');input.name=field;input.autocomplete=field==='surname'?'family-name':'given-name';
   input.required=true;input.minLength=2;input.maxLength=50;input.value=draft[field];
   input.addEventListener('input',()=>{draft[field]=input.value;});label.append(input);form.append(label);
 }
 const label=el('label','','consent'), cb=el('input');cb.type='checkbox';cb.required=true;cb.checked=draft.consent;cb.addEventListener('change',()=>{draft.consent=cb.checked});
 label.append(cb,el('span','Согласен на использование фамилии и имени для викторины и их показ на экране зала и телефонах зарегистрированных участников, если я выиграю.'));form.append(label);
 const go=el('button','Участвовать','act next');go.type='submit';form.append(go);
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;go.disabled=true;await post('register',{...draft,surname:draft.surname.trim(),name:draft.name.trim(),shareWinner:true,notice:"registered-guests-v1",round:state.round});go.disabled=false;});
 section.append(form);return section;
}
function chart(s){
 const total=s.counts.reduce((a,b)=>a+b,0), percentages=s.counts.map(n=>total?100*n/total:0), names=s.choices;
 const result=el('section','','chart');
 result.setAttribute('aria-label','Диаграмма: '+format[s.number]);
 const line=i=>{
   const row=el('div','','chart-row'+(s.correct===i?' correct-chart':''));
   row.style.setProperty('--tone',colors[i]);row.style.setProperty('--part',percentages[i]+'%');
   const label=el('div','','chart-label'), name=el('span',names[i]);name.prepend(el('i','','swatch'));
   if(s.correct===i){const ok=el('b',' ✓','right-answer');ok.setAttribute('aria-label','Правильный ответ');name.append(ok)}
   label.append(name,el('strong',s.counts[i]+' · '+Math.round(percentages[i])+'%'));row.append(label);
   if(s.number===1)row.append(el('div','','track'));return row;
 };
 if(s.number===1){names.forEach((_,i)=>result.append(line(i)));}
 if(s.number===2){
   const wrap=el('div','','donut-layout'), donut=el('div','','donut');
   let soFar=0;
   donut.style.setProperty('--wheel',total?'conic-gradient('+percentages.map((v,i)=>{const a=soFar;soFar+=v;return colors[i]+' '+a+'% '+soFar+'%';}).join(', ')+')':'#224236');
   const middle=el('div','','donut-center');middle.append(el('strong',String(total)),el('span','голосов'));donut.append(middle);
   const labels=el('div','','donut-labels');names.forEach((_,i)=>labels.append(line(i)));wrap.append(donut,labels);result.append(wrap);
 }
 if(s.number===3){
   const grid=el('div','','column-grid'), max=Math.max(1,...s.counts);
   names.forEach((name,i)=>{
     const col=el('div','','column-item'+(s.correct===i?' correct-chart':''));col.style.setProperty('--tone',colors[i]);col.style.setProperty('--height',100*s.counts[i]/max+'%');
     const bar=el('div','','column-track');bar.append(el('div','','column-fill'));
     col.append(el('strong',s.counts[i]+' · '+Math.round(percentages[i])+'%'),bar,el('span',name+(s.correct===i?' ✓':'')));grid.append(col);
   });result.append(grid);
 }
 if(s.correct!=null)result.append(el('p','Правильный ответ: '+names[s.correct],'right-answer'));
 return result;
}
function finalView(s){
 const wrap=el('section','','final-wrap');
 if(role==='guest'){
   if(s.winner){
     wrap.append(el('p','Победитель викторины'),el('h1',s.winner),el('strong',s.winnerPoints+' из '+s.length+' баллов','points'));
   }else{
     wrap.append(el('h1','Викторина завершена'));
     if(s.winnerPoints!=null)wrap.append(el('p','Баллы победителя: '+s.winnerPoints+' из '+s.length+'. Имя пока не опубликовано для участников.'));
   }
   if(s.myPoints!=null)wrap.append(el('p','Ваш результат: '+s.myPoints+' из '+s.length+'. Спасибо за участие!'));
   if(s.mayShareWinner){
     const settings=el('div','','settings');
     settings.append(button('Показать моё имя участникам',()=>post('allow_winner',{round:s.round,shareWinner:true})));
     wrap.append(settings);
   }
 }else if(s.winner){
   wrap.append(el('p','Победитель викторины'),el('h1',s.winner),el('strong',s.points+' из '+s.length+' баллов','points'));
   if(s.tied>1)wrap.append(el('p','Одинаковый лучший результат у нескольких участников. Победитель выбран жребием.'));
 }else if(s.owner){
   wrap.append(el('h1','Викторина завершена'),el('p','В этом раунде не было правильных ответов.'));
 }else{wrap.append(el('h1','Викторина завершена'),el('p','Имя победителя показывается на защищённом экране ведущего.'));}
 return wrap;
}
function render(){
 const s=state;
 if(role==='host'&&!s.owner){
  if(prev!=='no-owner'){prev='no-owner';root.replaceChildren(el('h1','Нужна ссылка ведущего'),el('p','Открой личную ссылку, которую получил в чате.'));}
  return;
 }
 const nextKey=JSON.stringify(s);if(prev===nextKey)return;prev=nextKey;
 const focused=document.activeElement?.name;
 root.replaceChildren();
 tag.textContent=s.phase==='lobby'?({host:'Ведущий',screen:'Экран зала',guest:'Участник'}[role]):s.phase==='final'?'Итоги':'Вопрос '+s.number+' из '+s.length;
 if(role==='host'){
   const counters=el('div','','counter');
   counters.append(el('span','Зарегистрировались: '+s.players,'badge'));
   if(!['lobby','final'].includes(s.phase))counters.append(el('span','Ответили: '+s.total+' из '+s.players,'badge'));
   root.append(counters);
 }
 if(s.phase==='final')root.append(finalView(s));
 else if(role==='guest'&&!s.registered){
   if(s.phase==='lobby'||s.phase==='open'&&s.number===1){root.append(registration());if(focused==='name'||focused==='surname')root.querySelector('[name="'+focused+'"]')?.focus();}
   else root.append(el('h1','Регистрация закрыта'),el('p','Можно следить за викториной на экране зала.'));
 } else if(s.phase==='lobby'){
   const wrap=el('section','','lobby'), copy=el('div');
   copy.append(el('h1',role==='screen'?'Подключайтесь к викторине':role==='host'?'Всё готово к старту':'Вы на месте'),el('p',role==='screen'?'Отсканируйте QR-код и введите фамилию и имя.':role==='host'?'Открой экран зала. Когда гости зарегистрируются, запускай первый вопрос.':'Вопрос появится, когда ведущий его откроет.'));
   wrap.append(copy);if(role==='screen'){const qr=el('img');qr.src='./qr.svg';qr.alt='QR-код для входа в викторину';wrap.append(qr);}root.append(wrap);
 }else if(role==='screen'&&['open','closed'].includes(s.phase)){
   const wrap=el('section','','question-only');wrap.append(el('h1',s.question));root.append(wrap);
 }else{
   root.append(el('h1',s.question));
   if(role==='guest'&&s.selected!=null)root.append(el('p','Ответ принят.','badge'));
   if(role==='guest'&&s.phase==='closed'&&s.selected==null)root.append(el('p','Голосование закрыто.'));
   if(s.counts&&s.choices)root.append(chart(s));
   else if(s.choices&&(role==='host'||s.phase==='open'&&s.selected==null)){
     const options=el('div','','stage');s.choices.forEach((choice,i)=>{
       const clickable=role==='guest'&&s.phase==='open'&&s.selected==null;
       const item=el(clickable?'button':'div','','choice');
       if(clickable){item.type='button';item.onclick=()=>post('vote',{round:s.round,number:s.number,choice:i});}
       item.append(el('b','АБВГ'[i]),el('span',choice));options.append(item);
     });root.append(options);
   }
 }
 if(role==='host'){
   const controls=el('div','','settings');
   const item={lobby:['Открыть вопрос','open'],open:['Закрыть голосование','closed'],closed:['Показать статистику','stats'],stats:['Показать правильный ответ','reveal'],reveal:s.number<s.length?['Следующий вопрос','next']:['Показать победителя','final']}[s.phase];
   const move=to=>post('host',{from:s.phase,to,round:s.round,number:s.number});
   if(item)controls.append(button(item[0],()=>move(item[1]),true));
   if(s.phase!=='lobby'||s.players>0)controls.append(button('Начать заново',()=>{if(confirm('Очистить регистрации и голоса текущей игры?'))move('reset');}));
   root.append(controls);
 }
}
async function refresh(force=false){
 if(loading&&!force)return;
 loading=true;
 const id=++batchId;
 try{
  const fresh=await call('state',{});
  if(id!==batchId)return;
  state=fresh;render();
  if(fail){fail=0;feedback.textContent='';}
 }catch{
  if(id!==batchId)return;
  fail++;if(fail>=2&&!busy)feedback.textContent='Нет связи. Пытаемся подключиться снова…';
 }finally{if(id===batchId)loading=false;}
}
async function post(action,data){
 if(busy)return;
 busy=true;feedback.textContent='';
 try{await call(action,data);await refresh(true);}
 catch(e){feedback.textContent=e.name==='TimeoutError'||e.message==='Failed to fetch'?'Нет связи. Попробуйте ещё раз.':e.message;}
 finally{busy=false;}
}
refresh();setInterval(()=>{if(!document.hidden&&!busy)refresh();},role==='guest'?2300+Math.random()*800:1100);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
