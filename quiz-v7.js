'use strict';
const role=document.body.dataset.role, root=document.getElementById('content'), tag=document.getElementById('tag'), feedback=document.getElementById('feedback');
const API='https://xedgnpkbojumxnyftpbd.supabase.co/functions/v1/quiz-tournament';
const colors=['#aff975','#67dfc4','#ffcb79','#bab5ff'];
const format=['','Полосы','Кольцо','Столбцы'];
let state, busy=false, loading=false, prev='', key='', voter='', fail=0, batchId=0;
const draft={surname:'',name:'',consent:false,publicScreen:false};
let ballotKey='', draftChoice=null, draftPhrase='', phraseId='', heartTimer, previewOpen=false;
if(role!=='guest'){
  try{
    const hit=location.hash.match(/^#([A-Za-z0-9_-]{32,100})$/);
    if(hit){key=hit[1];history.replaceState(null,'',location.pathname);sessionStorage.setItem('trial-quiz-host',key);}
    if(!key)key=sessionStorage.getItem('trial-quiz-host')||'';
  }catch{}
  const screen=document.getElementById('open-screen');if(screen&&key)screen.href='./screen.html?v=8#'+key;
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
 const publicLabel=el('label','','consent'), publicCb=el('input');publicCb.type='checkbox';publicCb.checked=draft.publicScreen;
 publicCb.addEventListener('change',()=>{draft.publicScreen=publicCb.checked;});
 publicLabel.append(publicCb,el('span','Если я выиграю, можно показать моё имя и баллы всем, кто откроет ссылку экрана зала.'));form.append(publicLabel);
 const go=el('button','Участвовать','act next');go.type='submit';form.append(go);
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;go.disabled=true;await post('register',{...draft,surname:draft.surname.trim(),name:draft.name.trim(),shareWinner:true,notice:"registered-guests-v1",publicNotice:"public-screen-v1",round:state.round});go.disabled=false;});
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
const vpnHint='Если подключение затянулось, отключите VPN и обновите страницу.';
const svgNS='http://www.w3.org/2000/svg';
function svg(tag,attributes={}){
 const node=document.createElementNS(svgNS,tag);
 for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
 return node;
}
function heart(s){
 const card=el('section','','heart-card');
 if(!s.phrases.length){card.append(el('p','Пока нет ответов.'));return card;}
 const layer=svg('svg',{viewBox:'0 0 760 478',role:'img','aria-label':'Сердце, составленное из слов участников'});
 const phrases=svg('g');layer.append(phrases);card.append(layer);
 // Rows describe where the text goes. No silhouette, fill, or border is drawn.
 const rows=[
  [37,[[183,264],[496,577]]],[62,[[138,298],[462,622]]],[89,[[108,331],[429,652]]],
  [116,[[82,356],[404,678]]],[143,[[68,692]]],[170,[[60,700]]],[197,[[68,692]]],
  [224,[[83,677]]],[251,[[104,656]]],[278,[[132,628]]],[305,[[168,592]]],
  [332,[[207,553]]],[359,[[246,514]]],[386,[[287,473]]],[413,[[328,432]]],[438,[[356,404]]]
 ];
 const ink=['#d7ffc1','#9ee7bf','#edffc6','#ffd98c','#effff4','#b9f08f'];
 const slots=rows.flatMap(([y,spans])=>spans.flatMap(([from,to])=>Array.from({length:Math.max(1,Math.round((to-from)/(y===197?149:105)))},(_,i)=>{
   const n=Math.max(1,Math.round((to-from)/(y===197?149:105))),w=(to-from)/n;
   return {x:from+w*(i+.5),y,w:w-7};
 })));
 const ordered=slots.map((p,i)=>({...p,i})).sort((a,b)=>Math.hypot((a.x-380)*.52,a.y-206)-Math.hypot((b.x-380)*.52,b.y-206));
 const counter=el('p','','heart-counter'), nav=el('div','','heart-nav');
 let page=0, pages=Math.ceil(s.phrases.length/slots.length);
 const quantity=s.phrases.reduce((sum,word)=>sum+(s.frequencies?.[word]||1),0);
 function draw(){
  phrases.replaceChildren();
  const unique=s.phrases.slice(page*slots.length,(page+1)*slots.length);
  for(const [rank,slot] of ordered.entries()){
    const repeating=rank>=unique.length;
    const value=unique[rank%unique.length];
    const count=s.frequencies?.[value]||1;
    const size=Math.max(10,Math.min(rank<7?27:23,slot.w/(Math.max(value.length,1)*.52),rank<7?22+Math.min(5,count-1):20));
    const canvasText=svg('text',{x:slot.x,y:slot.y,fill:ink[(rank+slot.i)%ink.length],
      opacity:repeating ? .68 : .99,'text-anchor':'middle','dominant-baseline':'central',
      'font-size':size,textLength:slot.w,lengthAdjust:'spacingAndGlyphs',class:'heart-word'});
    canvasText.textContent=value;
    canvasText.style.setProperty('--delay',Math.min(1050,rank*17)+'ms');
    canvasText.style.setProperty('--drift',(slot.x<380?-52:52)+'px');
    phrases.append(canvasText);
  }
  counter.textContent='Ответов: '+quantity+(pages>1?' · '+(page+1)+' / '+pages:'');
 }
 const step=offset=>{page=(page+offset+pages)%pages;draw();};
 draw();
 if(pages>1&&role==='screen'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)heartTimer=setInterval(()=>step(1),6800);
 if(pages>1)nav.append(button('‹',()=>step(-1)),counter,button('›',()=>step(1)));
 else nav.append(counter);
 if(role!=='screen')card.append(nav);
 return card;
}
function reflectForm(s){
 const form=el('form','','reflect-form'), label=el('label','Ваше слово'), field=el('input');
 field.name='reflection';field.required=true;field.type='text';field.autocomplete='off';field.maxLength=48;field.enterKeyHint='send';
 const valid=()=>/^[\p{L}]+(?:[-‐‑][\p{L}]+)*$/u.test(draftPhrase.trim());
 field.value=draftPhrase;field.placeholder='Например, доверие';
 const hint=el('small','Слово может появиться без вашего имени на экране зала и по его общедоступной ссылке. Не указывайте личные данные.');
 const count=el('span',field.value.length+' / 48','char-count');
 hint.id='reflection-hint';field.setAttribute('aria-describedby',hint.id);
 const go=el('button',s.reflectionCount?'Отправить ещё':'Отправить','act next');go.type='submit';go.disabled=!valid();
 field.addEventListener('input',()=>{draftPhrase=field.value;phraseId='';go.disabled=!valid();count.textContent=draftPhrase.length+' / 48';});
 label.append(field);form.append(label,count,hint,go);
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!valid())return;phraseId ||= crypto.randomUUID();go.disabled=true;field.disabled=true;await post('reflect',{round:s.round,number:s.number,answer:draftPhrase.trim(),answerId:phraseId,notice:'public-heart-v2'},()=>{
   draftPhrase='';phraseId='';field.value='';count.textContent='0 / 48';
 });field.disabled=false;go.disabled=!valid();});
 return form;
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
   if(s.mayShareWinner||s.maySharePublicScreen){
     const settings=el('div','','settings');
     if(s.mayShareWinner)settings.append(button('Показать моё имя участникам',()=>post('allow_winner',{round:s.round,shareWinner:true})));
     if(s.maySharePublicScreen)settings.append(button('Показать моё имя всем на экране зала',()=>{if(confirm('Имя и баллы будут видны всем, кто откроет ссылку экрана зала. Показать?'))post('allow_winner',{round:s.round,publicScreen:true,publicNotice:'public-screen-v1'});}));
     wrap.append(settings);
   }
 }else if(s.winner){
   wrap.append(el('p','Победитель викторины'),el('h1',s.winner),el('strong',s.points+' из '+s.length+' баллов','points'));
   if(s.tied>1)wrap.append(el('p','Одинаковый лучший результат у нескольких участников. Победитель выбран жребием.'));
 }else if(s.owner){
   wrap.append(el('h1','Викторина завершена'),el('p','В этом раунде не было правильных ответов.'));
 }else if(s.points!=null){wrap.append(el('h1','Победитель викторины'),el('strong',s.points+' из '+s.length+' баллов','points'),el('p','Имя доступно на экране, открытом из панели ведущего.'));}
 else{wrap.append(el('h1','Викторина завершена'),el('p','В этом раунде не было правильных ответов.'));}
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
 document.body.classList.toggle('clean-heart',role==='screen'&&s.reflection===true);
 clearInterval(heartTimer);
 const ballotScope=s.round+':'+s.number;if(ballotKey!==ballotScope){ballotKey=ballotScope;draftChoice=null;draftPhrase='';phraseId='';previewOpen=false;}
 root.replaceChildren();
 tag.textContent=s.phase==='lobby'?({host:'Ведущий',screen:'Экран зала',guest:'Участник'}[role]):s.phase==='final'?'Итоги':s.reflection?'Финальный вопрос · без баллов':'Вопрос '+s.number+' из '+s.length;
 if(role==='host'){
   const counters=el('div','','counter');
   counters.append(el('span','Зарегистрировались: '+s.players,'badge'));
   if(!['lobby','final'].includes(s.phase))counters.append(el('span','Ответили: '+s.total+' из '+s.players,'badge'));
   if(s.reflection&&s.phraseTotal!=null)counters.append(el('span','Слов: '+s.phraseTotal,'badge'));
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
 }else if(s.reflection){
   root.append(el('h1',s.question,'heart-title'));
   if(role==='screen'&&s.phase==='stats'&&s.phrases)root.append(heart(s));
   else if(role==='host'&&s.phase==='stats')root.append(el('p','Сердце показано на общем экране.'));
   else if(role==='host'&&s.phase==='closed'&&s.phrases){
     const details=el('details','','reflection-preview');details.append(el('summary','Просмотреть ответы перед показом'));
     details.open=previewOpen;
     details.addEventListener('toggle',()=>{if(details.isConnected)previewOpen=details.open;});
     const list=el('ul');for(const phrase of s.phrases){
       const row=el('li');row.append(el('span',phrase+(s.frequencies?.[phrase]>1?' · '+s.frequencies[phrase]:'')),button('Скрыть',()=>post('hide_reflection',{round:s.round,answer:phrase})));list.append(row);
     }
     details.append(list);root.append(details);
   }else if(role==='guest'){
     const used=s.reflectionCount??(s.reflected?1:0);
     if(used>0)root.append(el('p','Отправлено слов: '+used,'badge'));
     if(s.phase==='open'){
       root.append(el('p',used?'Можете добавить ещё одно слово.':'Отправляйте по одному слову. Количество ответов не ограничено.'));
       root.append(reflectForm(s));if(focused==='reflection')root.querySelector('[name="reflection"]')?.focus();
     }else root.append(el('p','Смотрите результат на экране зала.'));
   }else if(role==='screen')root.append(el('p','Ожидаем показ результатов.'));
   else root.append(el('p','Гости отправляют слова по одному. На экране зала до показа виден только вопрос.'));
 }else{
   root.append(el('h1',s.question));
   if(role==='guest'&&s.selected!=null)root.append(el('p','Ответ принят.','badge'));
   if(role==='guest'&&s.phase==='closed'&&s.selected==null)root.append(el('p','Голосование закрыто.'));
   if(s.counts&&s.choices)root.append(chart(s));
   else if(s.choices&&(role==='host'||s.phase==='open'&&s.selected==null)){
     const options=el('div','','stage');
     const clickable=role==='guest';
     const send=button('Отправить',async ()=>{
       if(draftChoice===null||busy)return;
       const picked=draftChoice;send.disabled=true;
       for(const entry of options.children)entry.disabled=true;
       await post('vote',{round:s.round,number:s.number,choice:picked});
       send.disabled=draftChoice===null;
       for(const entry of options.children)entry.disabled=false;
     },true);
     send.disabled=draftChoice===null;
     s.choices.forEach((choice,i)=>{
       const item=el(clickable?'button':'div','','choice'+(clickable&&draftChoice===i?' selected':''));
       if(clickable){
        item.type='button';item.setAttribute('aria-pressed',String(draftChoice===i));
        item.onclick=()=>{
         if(busy)return;
         draftChoice=i;
         [...options.children].forEach((entry,k)=>{entry.classList.toggle('selected',k===i);entry.setAttribute('aria-pressed',String(k===i));});
         send.disabled=false;
        };
       }
       item.append(el('b','АБВГ'[i]),el('span',choice));options.append(item);
     });root.append(options);
     if(clickable){options.setAttribute('role','group');options.setAttribute('aria-label','Варианты ответа');send.classList.add('send-choice');root.append(send);}
   }
 }
 if(role==='host'){
   const controls=el('div','','settings');
   const item=(s.reflection?
     {open:['Закрыть приём ответов','closed'],closed:['Показать сердце','stats'],stats:['Показать победителя','final']}:
     {lobby:['Открыть вопрос','open'],open:['Закрыть голосование','closed'],closed:['Показать статистику','stats'],stats:['Показать правильный ответ','reveal'],reveal:s.number<s.length?['Следующий вопрос','next']:['Открыть финальный вопрос','next']})[s.phase];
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
  fail++;if(fail>=2&&!busy)feedback.textContent='Нет связи. Пытаемся подключиться снова… '+vpnHint;
 }finally{if(id===batchId)loading=false;}
}
async function post(action,data,onAccepted){
 if(busy)return;
 busy=true;feedback.textContent='';
 try{await call(action,data);onAccepted?.();await refresh(true);}
 catch(e){feedback.textContent=e.name==='TimeoutError'||e.message==='Failed to fetch'?'Нет связи. Попробуйте ещё раз.':e.message;}
 finally{busy=false;}
}
if(document.body.dataset.demo==='heart60'){
 const frequencies=Object.fromEntries(window.heartSample60);
 state={phase:'stats',round:0,number:4,length:3,reflection:true,question:'Что для вас Сбер?',phrases:Object.keys(frequencies),frequencies};render();
}else{
 refresh();setInterval(()=>{if(!document.hidden&&!busy)refresh();},role==='guest'?2300+Math.random()*800:1100);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
}
