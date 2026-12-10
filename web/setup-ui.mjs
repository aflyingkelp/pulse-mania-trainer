const SETUP_VERSION=1;
const KEY_MODES=[4,6,7];
const KEYS={4:['D','F','J','K'],6:['S','D','F','J','K','L'],7:['S','D','F','Space','J','K','L']};
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const modesFor=skin=>(skin.supportedKeys||skin.modes||[]).map(mode=>Number(typeof mode==='object'?mode.Keys:mode)).filter(Number.isFinite);
const previewFor=skin=>typeof skin.preview==='string'&&/^(data:image\/(png|jpeg|webp);base64,|\.\.?\/|\/)/.test(skin.preview)?skin.preview:null;

/** First-visit preferences. Nothing changes until Finish; dismiss records only that setup was seen. */
export function installSetupUI({getSettings,applySettings,getSkins}){
 const dialog=document.createElement('dialog');dialog.id='firstVisitSetup';dialog.className='setup-dialog';dialog.setAttribute('aria-labelledby','setupTitle');dialog.setAttribute('aria-describedby','setupDescription');
 dialog.innerHTML=`<div class="setup-heading"><div><span class="setup-eyebrow">PULSE / QUICK SETUP</span><h2 id="setupTitle">Make it feel right.</h2><p id="setupDescription">Choose your skin and reading speed. You can change everything in Settings.</p></div><button class="setup-close" type="button" aria-label="Close setup">×</button></div><nav class="setup-steps" aria-label="Setup steps"><button type="button" data-setup-step="0" aria-current="step"><span>1</span> Skin</button><button type="button" data-setup-step="1"><span>2</span> Play style</button></nav><div class="setup-content"><section data-setup-panel="0" aria-labelledby="setupSkinTitle"><div class="setup-section-heading"><h3 id="setupSkinTitle">Choose a skin</h3><p>Original sprites from each skin, including its long notes and receptors.</p></div><div class="setup-skin-grid" role="radiogroup" aria-label="Skin"></div><p class="setup-skin-note">Each preview uses the skin’s actual note artwork.</p></section><section data-setup-panel="1" aria-labelledby="setupPlayTitle" hidden><div class="setup-section-heading"><h3 id="setupPlayTitle">Set your starting point</h3><p>These settings save on this browser.</p></div><div class="setup-selected-skin"></div><fieldset class="setup-fieldset"><legend>Key mode</legend><div class="setup-choices setup-key-modes" role="radiogroup" aria-label="Preferred key mode">${KEY_MODES.map(keys=>`<button type="button" role="radio" data-setup-keys="${keys}" aria-checked="false">${keys}K</button>`).join('')}</div><p class="setup-field-help setup-mode-help"></p><div class="setup-bindings" aria-label="Current key bindings"></div></fieldset><div class="setup-speed"><label for="setupScrollSpeed">Scroll speed <span>osu!mania scale</span></label><div class="setup-speed-control"><button type="button" data-setup-speed="-1" aria-label="Decrease setup scroll speed">−</button><input id="setupScrollSpeed" type="number" min="1" max="40" step="1" value="20" inputmode="numeric"><button type="button" data-setup-speed="1" aria-label="Increase setup scroll speed">+</button></div><p class="setup-field-help">Higher numbers make notes travel faster. Start at 20 and adjust with F3 / F4 during play.</p></div><fieldset class="setup-fieldset"><legend>Scroll direction</legend><div class="setup-choices setup-directions" role="radiogroup" aria-label="Scroll direction"><button type="button" role="radio" data-setup-up="false" aria-checked="true"><strong>Downscroll</strong><span>Notes fall toward the bottom</span></button><button type="button" role="radio" data-setup-up="true" aria-checked="false"><strong>Upscroll</strong><span>Notes rise toward the top</span></button></div></fieldset></section></div><p class="setup-status" role="status" aria-live="polite"></p><footer class="setup-footer"><button class="setup-later" type="button">Set up later</button><span class="setup-footer-actions"><button class="setup-back" type="button" hidden>Back</button><button class="accent setup-next" type="button">Continue</button></span></footer>`;
 document.body.append(dialog);
 let skins=[],draft={},step=0,saving=false,opener=null,seenInSession=false,openRequest=0;
 const $=selector=>dialog.querySelector(selector);
 const all=selector=>[...dialog.querySelectorAll(selector)];
 function selectedSkin(){return skins.find(skin=>skin.id===draft.skinId)||skins[0]}
 function setStep(value,focus=true){step=value;all('[data-setup-panel]').forEach(panel=>panel.hidden=Number(panel.dataset.setupPanel)!==step);all('[data-setup-step]').forEach(button=>{if(Number(button.dataset.setupStep)===step)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current')});$('.setup-back').hidden=step===0;$('.setup-next').textContent=step===0?'Continue':'Start training';$('.setup-content').scrollTop=0;if(focus){let target=step===0?$('.setup-skin[aria-checked=true]'):$('.setup-key-modes [aria-checked=true]');target?.focus({preventScroll:true})}}
 function setChecked(selector,match){all(selector).forEach(button=>{const on=match(button);button.setAttribute('aria-checked',String(on));button.tabIndex=on?0:-1})}
 function renderSelection(){
  const skin=selectedSkin();if(!skin)return;
  setChecked('.setup-skin',button=>button.dataset.setupSkin===draft.skinId);
  setChecked('[data-setup-keys]',button=>Number(button.dataset.setupKeys)===draft.preferredKeys);
  setChecked('[data-setup-up]',button=>(button.dataset.setupUp==='true')===draft.upscroll);
  const preview=previewFor(skin);$('.setup-selected-skin').innerHTML=`${preview?`<img src="${escapeHTML(preview)}" alt="" draggable="false">`:''}<div><strong>${escapeHTML(skin.name)}</strong><span>${escapeHTML(skin.author||'Original skin')}</span></div><button type="button" class="setup-change-skin">Change skin</button>`;
  $('.setup-change-skin').onclick=()=>setStep(0);
  const modes=modesFor(skin);$('.setup-mode-help').textContent=modes.length?`Original skin modes: ${modes.map(mode=>mode+'K').join(', ')}.${modes.includes(draft.preferredKeys)?'':' This skin has no complete sprite set for this key mode. Choose one of its original modes for matching artwork.'}`:'Choose the number of lanes you prefer. Chart key counts still determine gameplay.';
  const saved=getSettings()?.bindings?.[draft.preferredKeys];const keys=Array.isArray(saved)?saved.map(key=>key===' '?'Space':/^Key[A-Z]$/.test(key)?key.slice(3):String(key).replace(/^Digit/,'')):KEYS[draft.preferredKeys];
  $('.setup-bindings').innerHTML=keys.map(key=>`<kbd>${escapeHTML(key)}</kbd>`).join('');
 }
 function renderSkins(){
  $('.setup-skin-grid').innerHTML=skins.map(skin=>{const preview=previewFor(skin),modes=modesFor(skin);return `<button type="button" class="setup-skin" role="radio" aria-checked="false" data-setup-skin="${escapeHTML(skin.id)}"><span class="setup-skin-preview">${preview?`<img src="${escapeHTML(preview)}" alt="" draggable="false">`:'<span>Original<br>skin</span>'}</span><span class="setup-skin-copy"><strong>${escapeHTML(skin.name)}</strong><span>${escapeHTML(skin.author||'Original skin')}</span><small>${modes.length?modes.map(mode=>mode+'K').join(' / '):'Mania skin'}</small></span><span class="setup-skin-check" aria-hidden="true">✓</span></button>`}).join('');
  all('.setup-skin').forEach(button=>button.onclick=()=>{draft.skinId=button.dataset.setupSkin;renderSelection()});renderSelection();
 }
 function setBusy(value){saving=value;all('button,input').forEach(control=>control.disabled=value);dialog.setAttribute('aria-busy',String(value))}
 async function finish(applyDraft){
  if(saving)return;setBusy(true);$('.setup-status').textContent='';
  try{
   const value=Number($('#setupScrollSpeed').value);draft.scrollSpeed=Number.isFinite(value)?Math.max(1,Math.min(40,Math.round(value))):20;
   await applySettings(applyDraft?{...draft,skinLayout:true,skinKeys:true,setupVersion:SETUP_VERSION}:{setupVersion:SETUP_VERSION});
   seenInSession=true;dialog.close();opener?.focus?.({preventScroll:true});
  }catch(error){$('.setup-status').textContent='Could not save setup. '+(error?.message||'Please try again.')}finally{setBusy(false)}
 }
 async function open(){
  if(dialog.open||saving)return;const request=++openRequest;opener=document.activeElement;$('.setup-status').textContent='';
  try{skins=Array.from(await getSkins()||[]).filter(skin=>skin&&typeof skin.id==='string');if(request!==openRequest)return;if(!skins.length)throw Error('No skins are available yet.');let settings=getSettings()||{};draft={skinId:skins.some(skin=>skin.id===settings.skinId)?settings.skinId:skins[0].id,scrollSpeed:Number.isFinite(+settings.scrollSpeed)?Math.max(1,Math.min(40,Math.round(+settings.scrollSpeed))):20,upscroll:!!settings.upscroll,preferredKeys:KEY_MODES.includes(+settings.preferredKeys)?+settings.preferredKeys:4};$('#setupScrollSpeed').value=draft.scrollSpeed;renderSkins();setStep(0,false);dialog.showModal();$('.setup-skin[aria-checked=true]')?.focus({preventScroll:true})}
  catch(error){$('.setup-status').textContent=error?.message||'Setup could not load.';if(!dialog.open)dialog.showModal()}
 }
 function radioKeyboard(event){let target=event.target.closest('[role=radio]');if(!target||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;event.preventDefault();const buttons=[...target.closest('[role=radiogroup]').querySelectorAll('[role=radio]')];let index=buttons.indexOf(target);index=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(['ArrowRight','ArrowDown'].includes(event.key)?1:buttons.length-1))%buttons.length;buttons[index].click();buttons[index].focus()}
 dialog.addEventListener('keydown',radioKeyboard);dialog.addEventListener('cancel',event=>{event.preventDefault();void finish(false)});
 $('.setup-close').onclick=$('.setup-later').onclick=()=>void finish(false);
 $('.setup-back').onclick=()=>setStep(0);$('.setup-next').onclick=()=>step===0?setStep(1):void finish(true);
 all('[data-setup-step]').forEach(button=>button.onclick=()=>{if(!saving)setStep(Number(button.dataset.setupStep))});
 all('[data-setup-keys]').forEach(button=>button.onclick=()=>{draft.preferredKeys=Number(button.dataset.setupKeys);renderSelection()});
 all('[data-setup-up]').forEach(button=>button.onclick=()=>{draft.upscroll=button.dataset.setupUp==='true';renderSelection()});
 all('[data-setup-speed]').forEach(button=>button.onclick=()=>{let speed=Number($('#setupScrollSpeed').value);$('#setupScrollSpeed').value=Math.max(1,Math.min(40,(Number.isFinite(speed)?speed:20)+Number(button.dataset.setupSpeed)))});
 return{open,async maybeOpen(){if(!seenInSession&&Number(getSettings()?.setupVersion||0)<SETUP_VERSION)await open()},destroy(){openRequest++;dialog.remove()}};
}
