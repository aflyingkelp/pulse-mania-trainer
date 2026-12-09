const filters=[['all','All sessions'],['full','Full clears'],['practice','Practice'],['partial','Partial']];
const matches=(record,filter)=>filter==='all'||filter==='partial'&&record.aborted===true||filter==='practice'&&record.practice===true&&!record.aborted||filter==='full'&&!record.practice&&!record.aborted;

/** Adds a persistent Best plays / Sessions workspace around the existing render targets. */
export function installHistoryWorkspace({getScores=()=>[],onRender}={}){
 const page=document.getElementById('history'),player=document.getElementById('playerPanel'),info=document.getElementById('performanceInfo'),stats=document.getElementById('historyStats'),list=document.getElementById('historyList');
 if(!page||!player||!info||!stats||!list)return{update(){}};
 let tab='best',filter='all',query='';
 const workspace=document.createElement('div');workspace.className='performance-workspace';
 workspace.innerHTML=`<div class="workspace-tabs" role="tablist" aria-label="Performance views"><button id="performanceBestTab" class="on" role="tab" aria-selected="true" aria-controls="performanceBestPane" data-performance-tab="best">Best plays</button><button id="performanceSessionsTab" role="tab" aria-selected="false" aria-controls="performanceSessionsPane" data-performance-tab="sessions" tabindex="-1">Sessions</button></div><section id="performanceBestPane" class="history-pane best-plays-pane" role="tabpanel" aria-labelledby="performanceBestTab"></section><section id="performanceSessionsPane" class="history-pane sessions-pane" role="tabpanel" aria-labelledby="performanceSessionsTab" hidden><div class="history-filters"><div class="session-filter-options" role="group" aria-label="Filter sessions">${filters.map(([value,name])=>`<button data-history-filter="${value}" class="${value==='all'?'on':''}" aria-pressed="${value==='all'}">${name}<span data-history-count="${value}">0</span></button>`).join('')}</div><input id="historySearch" type="search" aria-label="Search sessions" placeholder="Find a song or difficulty…"></div><p id="historyFilterSummary" class="history-filter-summary" role="status"></p><div class="session-records"></div><p id="historyFilterEmpty" class="empty" hidden>No sessions match these filters. Try another filter or clear the search.</p></section>`;
 page.querySelector('.history-section-title')?.remove();
 page.append(workspace);
 const bestPane=workspace.querySelector('#performanceBestPane'),sessionsPane=workspace.querySelector('#performanceSessionsPane');
 bestPane.append(player,info);sessionsPane.querySelector('.session-records').append(stats,list);
 const tabs=[...workspace.querySelectorAll('[data-performance-tab]')],buttons=[...workspace.querySelectorAll('[data-history-filter]')],search=workspace.querySelector('#historySearch'),summary=workspace.querySelector('#historyFilterSummary'),empty=workspace.querySelector('#historyFilterEmpty');

 function apply(){
  const records=getScores(),scores=Array.isArray(records)?records:[],lookup=new Map(scores.map(record=>[record.id,record]));
  let shown=0,total=0;
  for(const row of list.querySelectorAll('.history-row')){
   const id=row.dataset.scoreId||row.querySelector('[data-result]')?.dataset.result,record=lookup.get(id);total++;
   const text=record?[record.title,record.version,record.keys+'K',record.ruleset].join(' ').toLowerCase():row.textContent.toLowerCase();
   row.hidden=!!record&&!matches(record,filter)||!!query&&!text.includes(query);
   if(!row.hidden)shown++;
  }
  for(const [value]of filters)workspace.querySelector('[data-history-count="'+value+'"]').textContent=scores.filter(record=>matches(record,value)).length;
  for(const button of buttons){const active=button.dataset.historyFilter===filter;button.classList.toggle('on',active);button.setAttribute('aria-pressed',String(active))}
  summary.textContent=scores.length?shown+' of '+total+' sessions shown':'Your completed plays and practice attempts will appear here.';
  empty.hidden=shown>0||scores.length===0;
 }
 function setTab(next,focus=false){
  tab=next==='sessions'?'sessions':'best';bestPane.hidden=tab!=='best';sessionsPane.hidden=tab!=='sessions';workspace.dataset.view=tab;
  for(const button of tabs){const active=button.dataset.performanceTab===tab;button.classList.toggle('on',active);button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;if(active&&focus)button.focus()}
  if(tab==='sessions')apply();
 }
 for(const button of tabs){button.onclick=()=>setTab(button.dataset.performanceTab);button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.code))return;e.preventDefault();setTab(e.code==='Home'?'best':e.code==='End'?'sessions':tab==='best'?'sessions':'best',true)}}
 for(const button of buttons)button.onclick=()=>{filter=button.dataset.historyFilter;apply()};
 search.oninput=()=>{query=search.value.trim().toLowerCase();apply()};
 setTab('best');
 return{update(){apply();setTab(tab)},showSessions(){setTab('sessions')},showBestPlays(){setTab('best')},refresh(){onRender?.();apply()}};
}
