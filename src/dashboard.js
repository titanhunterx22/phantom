'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const clientId=globalThis.crypto&&crypto.randomUUID?crypto.randomUUID():'phantom-dash-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const defaults={enabled:true,autoAnswers:true,showAnswerBubbles:true,mathModelInstalled:false,phantomAiState:'not-installed',phantomAiError:'',phantomDashboard:null};
let data={...defaults},aiLoading=false,aiReady=false;
function time(v){if(!v)return'—';const d=new Date(v);return isNaN(d)?'—':new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}).format(d)}
function date(v){if(!v)return'No scan recorded yet';const d=new Date(v);return isNaN(d)?'No scan recorded yet':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(d)}
function relative(v){if(!v)return'Waiting for first scan';const m=Math.max(0,Math.round((Date.now()-v)/60000));return m<1?'Scanned just now':m<60?'Scanned '+m+' min ago':m<1440?'Scanned '+Math.round(m/60)+' hr ago':'Scanned '+Math.round(m/1440)+' days ago'}
function modelLabel(){const s=data.phantomAiState||'not-installed';return aiReady||s==='ready'?'AI ready':aiLoading||s==='starting'||s==='progress'?'Loading':s==='error'?'Needs attention':data.mathModelInstalled?'Installed':'Not installed'}
function progress(v,label){if(Number.isFinite(v)){$('#progress-fill').style.width=Math.max(0,Math.min(100,v>1?v:v*100))+'%';$('#progress-percent').textContent=Math.round(Math.max(0,Math.min(100,v>1?v:v*100)))+'%'}if(label)$('#progress-label').textContent=label}
function renderAi(){
  const label=modelLabel();
  const installed=Boolean(data.mathModelInstalled||data.phantomAiState==='ready');
  $('#ai-pill').textContent=label;
  $('#ai-status').textContent=label;
  $('#model-status').textContent=label;
  $('#side-ai-status').textContent=label;
  $('#nav-ai-dot').classList.toggle('good',label==='AI ready');
  $('#side-ai-light').classList.toggle('good',label==='AI ready');
  $('#model-light').classList.toggle('good',label==='AI ready');
  $('#system-pill').textContent=!data.enabled?'Assistant disabled':label==='AI ready'?'All systems ready':'Assistant enabled';
  $('#system-pill').classList.toggle('good',data.enabled&&label==='AI ready');

  const button=$('#install-ai');
  button.disabled=aiLoading||aiReady;
  button.innerHTML=aiLoading?'Working…':installed?'Start Maths AI <span>↗</span>':'Install Maths AI <span>↓</span>';
  $('#ai-action-title').textContent=aiLoading?'Preparing your local maths AI':installed?'Your model is installed':'Install your maths AI';
  $('#ai-action-copy').textContent=aiLoading
    ? 'PHANTOM is preparing the model or downloading missing files. Keep this dashboard open.'
    : installed
      ? 'The model files are cached in Edge. Start the model here whenever you need it.'
      : 'The first download is approximately 1.2 GB and is stored in Edge’s local cache.';

  const errorBox=$('#ai-error');
  const errorText=String(data.phantomAiError||'');
  errorBox.hidden=!errorText||aiLoading||label==='AI ready';
  errorBox.textContent=errorBox.hidden?'':'Startup details: '+errorText;

  if(!aiLoading) progress(
    label==='AI ready'?100:0,
    label==='AI ready'?'Model loaded and ready':installed?'Installed · ready to start':label==='Needs attention'?'Could not start · see details below':'Ready to install'
  );
}

function empty(title,copy){const e=document.createElement('div');e.className='empty';const i=document.createElement('i');i.textContent='∑';const b=document.createElement('b');b.textContent=title;const s=document.createElement('small');s.textContent=copy;e.append(i,b,s);return e}
function questionRow(item,index,full){const row=document.createElement(full?'article':'div');row.className=full?'activity-question':'preview-row';const n=document.createElement('span');n.className=full?'activity-num':'q-index';n.textContent=String(index+1).padStart(2,'0');const copy=document.createElement('div');const status=item.status||'detected';const solved=status==='solved'||status==='ai-solved';const badge=document.createElement('span');badge.className=full?'q-status'+(solved?' solved':''):'q-result';badge.textContent=full?(status==='ai-solved'?'QWEN SOLVED':solved?'SOLVED':status==='unsupported'?'NEEDS AI':'DETECTED'):(solved?'Solved':'Detected');if(full){copy.className='activity-text';copy.textContent=item.text||'Question text unavailable'}else{copy.className='q-copy';const b=document.createElement('b');b.textContent=item.text||'Maths question';const s=document.createElement('small');s.textContent=item.answer||(status==='unsupported'?'Waiting for maths reasoning':'Detected on latest page');copy.append(b,s)}row.append(n,copy,badge);if(full&&(item.answer||item.detail)){const d=document.createElement('div');d.className='answer-detail';d.textContent=item.answer||item.detail;row.append(d)}return row}
function renderActivity() {
  const scan = data.phantomDashboard || {};
  const items = Array.isArray(scan.questions) ? scan.questions : [];
  const detected = Number.isFinite(scan.detectedCount) ? scan.detectedCount : items.length;
  const solved = Number.isFinite(scan.solvedCount)
    ? scan.solvedCount
    : items.filter(function (item) {
        return item.status === 'solved' || item.status === 'ai-solved';
      }).length;

  $('#detected').textContent = String(detected);
  $('#solved').textContent = String(solved);
  $('#scan-time').textContent = time(scan.lastScanAt);
  $('#scan-page').textContent = scan.pageTitle ? scan.pageTitle.slice(0, 34) : 'No page scanned yet';
  $('#last-updated').textContent = relative(scan.lastScanAt);
  $('#nav-count').textContent = String(detected);
  $('#activity-title').textContent = scan.pageTitle || 'No page scan recorded';
  $('#activity-url').textContent = scan.pageUrl || 'Visit a maths webpage to start.';
  $('#activity-time').textContent = date(scan.lastScanAt);

  const preview = $('#preview');
  const all = $('#all-questions');
  preview.replaceChildren();
  all.replaceChildren();

  if (!items.length) {
    preview.append(empty('No maths activity yet', 'Visit a page with maths questions. Your latest scan will appear here.'));
    all.append(empty('No questions to show', 'Detected questions will appear here after PHANTOM scans a page.'));
    return;
  }

  items.slice(0, 5).forEach(function (item, index) {
    preview.append(questionRow(item, index, false));
  });
  items.forEach(function (item, index) {
    all.append(questionRow(item, index, true));
  });
}

function renderSettings(){$('#setting-enabled').checked=Boolean(data.enabled);$('#setting-auto').checked=Boolean(data.autoAnswers);$('#setting-bubbles').checked=data.showAnswerBubbles!==false;$('#detect-status').textContent=data.enabled?'Scanning enabled for new pages':'Page assistant disabled';$('#detect-light').classList.toggle('good',Boolean(data.enabled))}
function render(){renderActivity();renderAi();renderSettings()}
function navigate(name){if(!['overview','questions','ai','settings'].includes(name))name='overview';$$('.page').forEach(p=>p.classList.toggle('visible',p.dataset.section===name));$$('.nav').forEach(b=>b.classList.toggle('active',b.dataset.page===name));$('#crumb').textContent=name==='ai'?'Local AI':name==='questions'?'Maths activity':name==='settings'?'Settings':'Overview';if(location.hash!=='#'+name)history.replaceState(null,'','#'+name)}
function save(changes){data={...data,...changes};chrome.storage.local.set(changes,()=>{$('#settings-feedback').textContent='Saved just now.';renderSettings()});render()}
chrome.runtime.onMessage.addListener(m=>{if(!m||m.target!=='phantom-ai-client'||m.clientId!==clientId)return;if(m.type==='starting'){aiLoading=true;data.phantomAiState='starting';data.phantomAiError='';progress(0,'Preparing model files')}else if(m.type==='progress'){aiLoading=true;data.phantomAiState='progress';const f=m.file?m.file.split('/').pop():'';progress(m.progress,f?'Downloading '+f:'Downloading model files')}else if(m.type==='ready'){aiLoading=false;aiReady=true;data.mathModelInstalled=true;data.phantomAiState='ready';chrome.storage.local.set({mathModelInstalled:true,phantomAiState:'ready',phantomAiError:''});progress(100,'Model loaded and ready')}else if(m.type==='error'){aiLoading=false;data.phantomAiState=m.stage==='solve'?'ready':'error';data.phantomAiError=m.message||'Local maths AI error';chrome.storage.local.set({phantomAiState:data.phantomAiState,phantomAiError:data.phantomAiError});progress(0,'Setup failed · '+data.phantomAiError)}renderAi()});
chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local')return;Object.keys(changes).forEach(k=>data[k]=changes[k].newValue);render()});
$('#install-ai').addEventListener('click',async()=>{if(aiLoading||aiReady)return;aiLoading=true;data.phantomAiState='starting';data.phantomAiError='';renderAi();progress(2,'Starting PHANTOM local AI');try{const r=await chrome.runtime.sendMessage({target:'phantom-ai-background',clientId,type:'load'});if(!r||!r.ok)throw new Error(r&&r.error?r.error:'PHANTOM could not start its internal AI host.')}catch(e){aiLoading=false;data.phantomAiState='error';data.phantomAiError=e.message||String(e);chrome.storage.local.set({phantomAiState:'error',phantomAiError:data.phantomAiError});progress(0,'Could not start · '+data.phantomAiError);renderAi()}});
$$('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));$$('[data-goto]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.goto)));
$('#refresh').addEventListener('click',()=>chrome.storage.local.get(defaults,s=>{data={...defaults,...s};render()}));
$('#clear-activity').addEventListener('click',()=>chrome.storage.local.remove('phantomDashboard',()=>{data.phantomDashboard=null;renderActivity()}));
$('#setting-enabled').addEventListener('change',e=>save({enabled:e.target.checked}));$('#setting-auto').addEventListener('change',e=>save({autoAnswers:e.target.checked}));$('#setting-bubbles').addEventListener('change',e=>save({showAnswerBubbles:e.target.checked}));
$('#reset-settings').addEventListener('click',()=>{save({enabled:true,autoAnswers:true,showAnswerBubbles:true});$('#settings-feedback').textContent='Default settings restored.'});
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
chrome.storage.local.get(defaults,s=>{data={...defaults,...s};render();navigate(location.hash.slice(1)||'overview')});
