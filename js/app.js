"use strict";

/* INIT */
(async function init(){
  try{
    try{ await dictMigrateFromSmallStore(); }catch(e){ console.warn('Перенос словарей в большое хранилище:', e); }
    requestPersistentStorage();
    await loadDatabase();
    const dark=LS.get("theme_dark","true")!=="false";
    setNightTheme(dark);
    const am=LS.get("anagram_mode","false")==="true";
    document.getElementById("anagramModeSwitch").checked=am;
    const sl=LS.get('suggestion_limit',null);
    if(sl!==null){const l=parseInt(sl,10);if(!isNaN(l)&&l>=1)document.getElementById('suggestionLimit').value=l;}
    const so=LS.get('suggestion_order',null);
    if(so){suggestionOrder=so;document.getElementById('suggestionOrder').value=so;}
    const sbv=LS.get('base_value',null);
    if(sbv!==null){const b=parseInt(sbv,10);if(!isNaN(b)&&b>=2){baseValue=b;document.getElementById('baseValueInput').value=b;}}
    initCombinator();
    await loadRhymeDatabase();
    const rt=document.getElementById('rhymeThemeSwitch');
    if(rt){rt.checked=document.body.classList.contains('night');rt.addEventListener('change',e=>setNightTheme(e.target.checked));}
    if(LS.get('meditation_mode','0')==='1' && typeof setMeditation==='function') setMeditation(true);
    const gt=document.getElementById('gameThemeSwitch');
    if(gt){gt.checked=document.body.classList.contains('night');gt.addEventListener('change',e=>setNightTheme(e.target.checked));}
    const ta=document.getElementById('rhymeText');
    const rs=document.getElementById('rhymeSearch');
    const rb=document.getElementById('rhymeBaseValue');
    if(ta){ta.addEventListener('input',()=>{clearTimeout(window._rd);window._rd=setTimeout(updateRhymeSuggestions,250);});ta.addEventListener('click',()=>{clearTimeout(window._rc);window._rc=setTimeout(updateRhymeSuggestions,50);});ta.addEventListener('keyup',(e)=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Delete','Backspace','Enter'].includes(e.key)){clearTimeout(window._rc2);window._rc2=setTimeout(updateRhymeSuggestions,100);}});}
    if(rs)rs.addEventListener('input',updateRhymeSuggestions);
    if(rb)rb.addEventListener('input',updateRhymeSuggestions);
    const rl=document.getElementById('rhymeSuggestionLimit');
    if(rl){const savedLim=LS.get('rhyme_suggestion_limit',null);if(savedLim!==null)rl.value=savedLim;rl.addEventListener('input',()=>{let v=parseInt(rl.value,10);if(isNaN(v)||v<1)v=1;try{localStorage.setItem('rhyme_suggestion_limit',String(v));}catch(e){}updateRhymeSuggestions();});}
    const ro=document.getElementById('rhymeSuggestionOrder');
    if(ro){const savedOrd=LS.get('rhyme_suggestion_order',null);if(savedOrd)ro.value=savedOrd;ro.addEventListener('change',()=>{try{localStorage.setItem('rhyme_suggestion_order',ro.value);}catch(e){}updateRhymeSuggestions();});}
    updateRhymeDbInfo();
    updateDictUndoButtons();
    const sm=LS.get('rhyme_display_mode','inline')||'inline';
    applyRhymeDisplayMode(sm);
    const sa=LS.get('active_app','vechnoe')||'vechnoe';
    switchApp(sa);
    updateInfoAndSuggestions();
    
    // Обновление настроек дыхания при изменении полей
    ['breathIn', 'breathHold1', 'breathOut', 'breathHold2'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        const saved = LS.get('breath_' + id, null);
        if (saved) el.value = saved;
        el.addEventListener('input', () => {
          localStorage.setItem('breath_' + id, el.value);
          if (gameActive) startBreathing(true);
        });
      }
    });

    startVisualizer();
    console.log('✅ Инициализация завершена (Sound & Game Edition)');
  }catch(e){console.error('Ошибка инициализации:',e);}
})();
