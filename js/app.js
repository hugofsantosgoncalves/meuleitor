(() => {
  'use strict';
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const DB = window.MLDB;
  const state = { books: [], filter: 'all', sort: 'recent', currentBook: null, pdf: null, pdfPage: 1, pdfScale: 1, pdfViewMode: 'reflow', epub: null, rendition: null, readingStartedAt: null, currentText: '', currentLocation: null, readerPrefs: { fontSize:21, lineHeight:1.58, margin:19, theme:'paper' }, speechPrefs: { voice:'', rate:0.90, pitch:1.0, timer:0, profile:'natural', language:'pt-PT', smartPauses:true }, speech: { active:false, paused:false, chunks:[], index:0, timer:null, pauseTimer:null, watchdog:null, utterance:null, retry:0, selectionOnly:false, voiceName:'' }, wakeLock: { sentinel:null, retryTimer:null, unsupportedNotified:false } };

  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    bindUI();
    await registerSW();
    await checkPin();
    state.books = await DB.getAll('books');
    const goal = await DB.setting('dailyGoal', 30);
    $('#dailyGoal').value = goal; $('#goalLabel').textContent = `${goal} min`;
    await loadReaderPrefs();
    await loadSpeechPrefs();
    warmSpeechVoices();
    bindWakeLockLifecycle();
    renderLibrary(); renderStats(); updateStorageInfo(); showInstallHint();
    if (navigator.storage?.persist) navigator.storage.persist().catch(()=>{});
  }

  function bindUI() {
    $$('.bottom-nav button').forEach(b => b.addEventListener('click', () => showScreen(b.dataset.screen)));
    $('#fileInput').addEventListener('change', e => importFiles(e.target.files, e.target));
    $('#emptyFileInput').addEventListener('change', e => importFiles(e.target.files, e.target));
    $('#searchToggle').addEventListener('click', () => { $('#librarySearch').classList.toggle('hidden'); if(!$('#librarySearch').classList.contains('hidden')) $('#librarySearchInput').focus(); });
    $('#librarySearchInput').addEventListener('input', renderLibrary);
    $('#sortSelect').addEventListener('change', e => { state.sort = e.target.value; renderLibrary(); });
    $('#libraryFilters').addEventListener('click', e => { if(!e.target.dataset.filter) return; $$('#libraryFilters button').forEach(x=>x.classList.remove('active')); e.target.classList.add('active'); state.filter=e.target.dataset.filter; renderLibrary(); });
    $('#searchModes').addEventListener('click', e => { if(!e.target.dataset.mode) return; $$('#searchModes button').forEach(x=>x.classList.remove('active')); e.target.classList.add('active'); });
    $('#runGlobalSearch').addEventListener('click', runGlobalSearch); $('#globalQuery').addEventListener('keydown', e => { if(e.key==='Enter') runGlobalSearch(); });
    $('#scholarAll').addEventListener('click', runScholar); $('#scholarNotebook').addEventListener('click', showGlobalNotebook);
    $('#dailyGoal').addEventListener('input', e => $('#goalLabel').textContent=`${e.target.value} min`);
    $('#dailyGoal').addEventListener('change', async e => { await DB.setSetting('dailyGoal', Number(e.target.value)); renderStats(); });
    $('#dismissInstall').addEventListener('click', () => { localStorage.setItem('installHintDismissed','1'); $('#installBanner').classList.add('hidden'); });
    $('#closeReader').addEventListener('click', closeReader); $('#readerMenuBtn').addEventListener('click',()=>$('#readerMenu').classList.toggle('hidden'));
    $('#pdfBookMode').addEventListener('click',()=>setPdfViewMode('reflow')); $('#pdfOriginalMode').addEventListener('click',()=>setPdfViewMode('original'));
    $('#pdfZoomOut').addEventListener('click',()=>changePdfZoom(-0.2)); $('#pdfZoomIn').addEventListener('click',()=>changePdfZoom(0.2)); $('#pdfFitWidth').addEventListener('click',fitPdfWidth);
    $('#fontSmaller').addEventListener('click',()=>changeReaderFont(-2)); $('#fontLarger').addEventListener('click',()=>changeReaderFont(2)); $('#readerAppearance').addEventListener('click',openReaderAppearance);
    $('#prevPage').addEventListener('click', prevReader); $('#nextPage').addEventListener('click', nextReader);
    $('#toggleFavorite').addEventListener('click', toggleFavorite); $('#addNote').addEventListener('click', addNote); $('#saveSelection').addEventListener('click', saveSelection); $('#speakCurrent').addEventListener('click', startSpeech); $('#audioSettings').addEventListener('click', openSpeechSettings); $('#stopSpeech').addEventListener('click', stopSpeech); $('#speechPause').addEventListener('click', toggleSpeechPause); $('#speechStopMini').addEventListener('click', stopSpeech); $('#ocrPage').addEventListener('click', ocrCurrentPage); $('#bookInfo').addEventListener('click', editBookInfo);
    $('#modalClose').addEventListener('click', closeModal); $('#modal').addEventListener('click', e => { if(e.target.id==='modal') closeModal(); });
    $('#createBackup').addEventListener('click', createBackup); $('#restoreInput').addEventListener('change', e => restoreBackup(e.target.files[0]));
    $('#exportNotebook').addEventListener('click', exportGlobalNotebook); $('#setPin').addEventListener('click', configurePin); $('#requestPersistence').addEventListener('click', requestPersistence); $('#openHelp').addEventListener('click', showHelp);
  }

  async function registerSW(){ if('serviceWorker' in navigator){ try{await navigator.serviceWorker.register('sw.js');}catch(e){console.warn('SW',e);} } }
  function showInstallHint(){ const standalone=window.matchMedia('(display-mode: standalone)').matches || navigator.standalone; if(!standalone && !localStorage.getItem('installHintDismissed')) $('#installBanner').classList.remove('hidden'); }

  function showScreen(name) {
    const titles={library:'Biblioteca',search:'Pesquisa',scholar:'Scholar',stats:'Estatísticas',settings:'Definições'};
    $$('.screen').forEach(s=>s.classList.remove('active')); $(`#${name}Screen`).classList.add('active');
    $$('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.screen===name)); $('#screenTitle').textContent=titles[name];
    if(name==='stats') renderStats(); if(name==='settings') updateStorageInfo();
  }

  async function importFiles(fileList, sourceInput=null) {
    const files=[...fileList]; if(!files.length) return; showBusy(`A importar ${files.length} ficheiro(s)…`);
    try {
      for(const file of files){
        const ext=(file.name.split('.').pop()||'').toLowerCase(); if(!['pdf','docx','epub'].includes(ext)) continue;
        const id=crypto.randomUUID(); const base=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
        const book={id,title:base,author:'',type:ext,fileName:file.name,size:file.size,createdAt:Date.now(),updatedAt:Date.now(),lastOpenedAt:0,progress:0,position:null,status:'unread',favorite:false,category:'',tags:[],rating:0,year:'',publisher:'',edition:'',isbn:'',doi:'',language:'pt',cover:null};
        await DB.put('files',{id,blob:file});
        try { if(ext==='pdf') await hydratePdfMetadata(book,file); else if(ext==='docx') await hydrateDocxMetadata(book,file); else await hydrateEpubMetadata(book,file); } catch(e){ console.warn('metadata',e); }
        await DB.put('books',book); state.books.push(book);
      }
      toast('Importação concluída'); renderLibrary();
    } catch(e){console.error(e); const name=e?.name||''; if(name==='NotReadableError') toast('O iPhone não conseguiu ler o ficheiro. Abre Ficheiros, descarrega-o do iCloud e tenta novamente.'); else if(name==='QuotaExceededError') toast('Sem espaço suficiente para guardar este livro. Liberta espaço ou remove livros antigos.'); else toast('Não foi possível importar o ficheiro. Tenta escolhê-lo novamente na app Ficheiros.');} finally {hideBusy(); if(sourceInput) sourceInput.value=''; $('#fileInput').value=''; $('#emptyFileInput').value='';}
  }

  async function hydratePdfMetadata(book,file){
    if(!window.pdfjsLib) return; const data=await file.arrayBuffer(); const pdf=await pdfjsLib.getDocument({data}).promise; const meta=await pdf.getMetadata().catch(()=>null);
    if(meta?.info?.Title) book.title=meta.info.Title; if(meta?.info?.Author) book.author=meta.info.Author; book.pageCount=pdf.numPages;
    const page=await pdf.getPage(1); const viewport=page.getViewport({scale:.45}); const canvas=document.createElement('canvas'); canvas.width=viewport.width;canvas.height=viewport.height; await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise; book.cover=canvas.toDataURL('image/jpeg',.75);
  }
  async function hydrateDocxMetadata(book,file){ if(!window.mammoth) return; const r=await mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()}); const text=stripHtml(r.value).trim(); const first=text.split(/\n+/).find(x=>x.trim().length>3); if(first && first.length<120) book.title=first.trim(); }
  async function hydrateEpubMetadata(book,file){ if(!window.ePub) return; const epub=ePub(await file.arrayBuffer()); await epub.ready; const m=epub.package.metadata; if(m?.title) book.title=m.title; if(m?.creator) book.author=Array.isArray(m.creator)?m.creator.join(', '):m.creator; try{const cover=await epub.coverUrl(); if(cover){const r=await fetch(cover); if(r.ok) book.cover=await blobToDataURL(await r.blob());}}catch{} epub.destroy(); }

  function renderLibrary(){
    const q=normalize($('#librarySearchInput').value||''); let arr=[...state.books];
    if(state.filter==='reading') arr=arr.filter(b=>b.status==='reading'); if(state.filter==='finished') arr=arr.filter(b=>b.status==='finished'); if(state.filter==='favorite') arr=arr.filter(b=>b.favorite);
    if(q) arr=arr.filter(b=>normalize([b.title,b.author,b.category,...(b.tags||[])].join(' ')).includes(q));
    arr.sort((a,b)=> state.sort==='title' ? a.title.localeCompare(b.title,'pt') : state.sort==='author' ? (a.author||'').localeCompare(b.author||'','pt') : state.sort==='progress' ? (b.progress||0)-(a.progress||0) : (b.lastOpenedAt||b.createdAt)-(a.lastOpenedAt||a.createdAt));
    $('#bookGrid').innerHTML=arr.map(bookCardHtml).join('');
    $$('#bookGrid .book-card').forEach(el=>el.addEventListener('click',()=>openBook(el.dataset.id)));
    $('#emptyLibrary').classList.toggle('hidden',state.books.length>0); $('#bookGrid').classList.toggle('hidden',state.books.length===0);
    renderContinue();
  }
  function bookCardHtml(b){ const cover=b.cover?`<img src="${escapeAttr(b.cover)}" alt="">`:`<div class="cover-fallback">${escapeHtml(b.title)}</div>`; return `<article class="book-card" data-id="${b.id}"><div class="cover-wrap">${cover}${b.favorite?'<span class="favorite-badge">★</span>':''}</div><div class="book-title">${escapeHtml(b.title)}</div><div class="book-author">${escapeHtml(b.author||b.type.toUpperCase())}</div><div class="mini-progress"><i style="width:${Math.round((b.progress||0)*100)}%"></i></div></article>`; }
  function renderContinue(){ const recent=[...state.books].filter(b=>b.lastOpenedAt).sort((a,b)=>b.lastOpenedAt-a.lastOpenedAt)[0]; const w=$('#continueWrap'); if(!recent){w.innerHTML='';return;} w.innerHTML=`<div class="continue-card" data-id="${recent.id}">${recent.cover?`<img src="${escapeAttr(recent.cover)}" alt="">`:''}<div><div class="eyebrow">CONTINUAR A LER</div><h2>${escapeHtml(recent.title)}</h2><p>${escapeHtml(recent.author||recent.type.toUpperCase())} · ${Math.round((recent.progress||0)*100)}%</p><button class="secondary">Continuar</button></div></div>`; $('.continue-card',w).addEventListener('click',()=>openBook(recent.id)); }

  async function openBook(id, target=null){
    const b=state.books.find(x=>x.id===id); if(!b) return; state.currentBook=b; state.readingStartedAt=Date.now(); b.lastOpenedAt=Date.now(); if(b.status==='unread') b.status='reading'; await DB.put('books',b);
    $('#readerTitle').textContent=b.title; $('#readerSubtitle').textContent=b.author||b.type.toUpperCase(); $('#readerOverlay').classList.remove('hidden'); $('#readerMenu').classList.add('hidden');
    void requestReaderWakeLock();
    const fileRec=await DB.get('files',id); if(!fileRec){toast('Ficheiro do livro não encontrado.');return;}
    showBusy('A abrir livro…'); try{ if(b.type==='pdf') await openPdf(fileRec.blob,target); else if(b.type==='docx') await openDocx(fileRec.blob,target); else await openEpub(fileRec.blob,target); } finally{hideBusy();}
  }

  async function openPdf(blob,target){
    cleanupReader(); const pdf=await pdfjsLib.getDocument({data:await blob.arrayBuffer()}).promise; state.pdf=pdf; state.pdfPage=target?.page||state.currentBook.position?.page||1; state.pdfScale=1;
    state.pdfViewMode=await DB.setting('pdfViewMode','reflow');
    $('#readerBody').innerHTML='<div id="pdfStage" class="pdf-stage"></div>'; $('#readerControls').classList.remove('hidden'); $('#ocrPage').classList.remove('hidden'); updateReaderToolVisibility(); await renderPdfPage({resetTop:true});
  }
  async function renderPdfPage({resetTop=false}={}){
    const page=await state.pdf.getPage(state.pdfPage); const tc=await page.getTextContent();
    let readable=pdfTextContentToReadable(tc); const cached=await DB.get('texts',state.currentBook.id); const ocrText=cached?.pages?.[state.pdfPage]||'';
    if(readable.replace(/\s/g,'').length<25 && ocrText) readable=ocrText;
    state.currentText=readable.trim(); state.currentLocation={page:state.pdfPage};
    const stage=$('#pdfStage')||$('.pdf-stage');
    if(state.pdfViewMode==='reflow' && state.currentText){
      stage.className='pdf-stage reflow';
      const paragraphs=ocrText && readable===ocrText ? textToParagraphs(ocrText) : pdfTextContentToParagraphs(tc);
      stage.innerHTML=`<article id="pdfReflowReader" class="reflow-reader pdf-reflow-reader">${paragraphs.map((x,i)=>`<p${isPdfHeading(x,i,paragraphs)?' class="pdf-heading"':''}>${escapeHtml(x)}</p>`).join('')}<div class="pdf-page-number">Página ${state.pdfPage}</div></article>`;
      applyReaderPrefs();
    } else {
      if(state.pdfViewMode==='reflow' && !state.currentText){ state.pdfViewMode='original'; await DB.setSetting('pdfViewMode','original'); toast('Esta página não tem texto extraível. A mostrar o PDF original.'); updateReaderToolVisibility(); }
      stage.className='pdf-stage original'; stage.innerHTML='<canvas id="pdfCanvas"></canvas>';
      const base=page.getViewport({scale:1}); const maxW=Math.max(240,stage.clientWidth-24); const fitScale=maxW/base.width; const cssScale=Math.max(.35,Math.min(4,fitScale*state.pdfScale)); const viewport=page.getViewport({scale:cssScale}); const canvas=$('#pdfCanvas'); const dpr=Math.min(window.devicePixelRatio||1,2.25); canvas.width=Math.floor(viewport.width*dpr);canvas.height=Math.floor(viewport.height*dpr);canvas.style.width=`${viewport.width}px`;canvas.style.height=`${viewport.height}px`; const ctx=canvas.getContext('2d'); await page.render({canvasContext:ctx,viewport,transform:dpr===1?null:[dpr,0,0,dpr,0,0]}).promise;
      enablePdfDoubleTap(stage);
    }
    if(resetTop) resetReaderViewport();
    const p=state.pdfPage/state.pdf.numPages; updateReaderProgress(p,`Página ${state.pdfPage} de ${state.pdf.numPages}`); await saveBookProgress(p,{page:state.pdfPage}); updateReaderToolVisibility();
  }
  async function openDocx(blob,target){
    cleanupReader(); $('#readerControls').classList.add('hidden'); $('#ocrPage').classList.add('hidden'); const r=await mammoth.convertToHtml({arrayBuffer:await blob.arrayBuffer()}); const safe=sanitizeHtml(r.value); $('#readerBody').innerHTML=`<article id="reflowReader" class="reflow-reader">${safe}</article>`; state.currentText=stripHtml(r.value); updateReaderToolVisibility(); applyReaderPrefs(); const body=$('#readerBody'); body.scrollTop=target?.offset||state.currentBook.position?.offset||0; body.onscroll=debounce(async()=>{const max=Math.max(1,body.scrollHeight-body.clientHeight);const p=Math.min(1,body.scrollTop/max);state.currentLocation={offset:body.scrollTop};await saveBookProgress(p,{offset:body.scrollTop});},250); updateReaderProgress(state.currentBook.progress||0,`${Math.round((state.currentBook.progress||0)*100)}%`);
  }
  async function openEpub(blob,target){
    cleanupReader(); $('#readerControls').classList.remove('hidden'); $('#ocrPage').classList.add('hidden'); $('#readerBody').innerHTML='<div id="epubStage" class="epub-stage"></div>'; updateReaderToolVisibility(); state.epub=ePub(await blob.arrayBuffer()); state.rendition=state.epub.renderTo('epubStage',{width:'100%',height:'100%',flow:'paginated',manager:'default',allowScriptedContent:false}); await state.epub.ready; applyEpubReaderPrefs(); const loc=target?.cfi||state.currentBook.position?.cfi||undefined; await state.rendition.display(loc); try{await state.epub.locations.generate(1200);}catch{}
    state.rendition.on('relocated',async locObj=>{const p=state.epub.locations?.percentageFromCfi?.(locObj.start.cfi)||locObj.start.percentage||state.currentBook.progress||0; state.currentLocation={cfi:locObj.start.cfi}; updateReaderProgress(p,`${Math.round(p*100)}%`); await saveBookProgress(p,{cfi:locObj.start.cfi}); setTimeout(updateEpubVisibleText,80);});
    state.rendition.on('selected', cfiRange => { state.lastEpubSelection=cfiRange; toast('Seleção pronta para guardar.'); });
    const textRec=await DB.get('texts',state.currentBook.id); if(textRec) state.currentText=textRec.text; setTimeout(updateEpubVisibleText,100);
  }
  function cleanupReader(){ try{state.rendition?.destroy();}catch{} try{state.epub?.destroy();}catch{} state.rendition=null;state.epub=null;state.pdf=null;state.currentText=''; $('#readerBody').innerHTML=''; $('#readerBody').onscroll=null; $('#pdfModeSwitch')?.classList.add('hidden'); $('#pdfZoomTools')?.classList.add('hidden'); }

  async function saveBookProgress(progress,position){ const b=state.currentBook;if(!b)return;b.progress=Math.max(0,Math.min(1,progress||0));b.position=position;b.updatedAt=Date.now(); if(b.progress>=.995){b.status='finished';b.finishedAt=Date.now();} await DB.put('books',b); }
  function updateReaderProgress(p,label){ $('#readerProgress').style.width=`${Math.round((p||0)*100)}%`;$('#readerPosition').textContent=label; }
  async function prevReader(){ if(!state.currentBook)return; if(state.currentBook.type==='pdf'&&state.pdfPage>1){state.pdfPage--;await renderPdfPage({resetTop:true});} else if(state.currentBook.type==='epub'){await state.rendition?.prev();resetReaderViewport();} }
  async function nextReader(){ if(!state.currentBook)return; if(state.currentBook.type==='pdf'&&state.pdfPage<state.pdf.numPages){state.pdfPage++;await renderPdfPage({resetTop:true});} else if(state.currentBook.type==='epub'){await state.rendition?.next();resetReaderViewport();} }
  async function closeReader(){ await recordReadingSession(); stopSpeech(); await releaseReaderWakeLock(); cleanupReader(); $('#readerOverlay').classList.add('hidden'); state.currentBook=null; state.readingStartedAt=null; state.books=await DB.getAll('books'); renderLibrary(); }
  async function recordReadingSession(){ if(!state.readingStartedAt)return; const mins=Math.max(0,Math.round((Date.now()-state.readingStartedAt)/60000)); if(mins<1)return; const date=dayKey(new Date()); const s=await DB.get('stats',date)||{date,minutes:0}; s.minutes+=mins; await DB.put('stats',s); state.readingStartedAt=Date.now(); }

  async function toggleFavorite(){ const b=state.currentBook;b.favorite=!b.favorite;await DB.put('books',b);$('#toggleFavorite').textContent=b.favorite?'★ Favorito':'☆ Favorito';toast(b.favorite?'Adicionado aos favoritos':'Retirado dos favoritos'); }
  async function addNote(){ const text=prompt('Nota sobre esta passagem/página:'); if(!text?.trim())return; const a={id:crypto.randomUUID(),bookId:state.currentBook.id,type:'note',text:text.trim(),quote:'',location:state.currentLocation,createdAt:Date.now(),tag:'Nota'};await DB.put('annotations',a);toast('Nota guardada'); }
  async function saveSelection(){
    let quote=''; if(state.currentBook.type==='epub'&&state.lastEpubSelection){quote='Seleção EPUB';} else quote=window.getSelection?.().toString().trim()||'';
    if(!quote&&state.currentBook.type==='pdf') quote=prompt('Cola ou escreve o excerto a destacar:')||''; if(!quote){toast('Seleciona texto primeiro.');return;}
    const a={id:crypto.randomUUID(),bookId:state.currentBook.id,type:'highlight',text:'',quote,location:state.currentLocation,createdAt:Date.now(),tag:'Destaque'}; await DB.put('annotations',a);toast('Destaque guardado');
  }
  function startSpeech(){
    if(!('speechSynthesis' in window)){toast('A leitura em voz alta não está disponível neste Safari.');return;}
    const selected=window.getSelection?.().toString().trim()||'';
    const raw=selected||state.currentText||'';
    const text=prepareSpeechText(raw);
    if(!text){toast('Ainda não há texto disponível para leitura. Experimenta o modo Livro ou OCR.');return;}
    if(state.speech.active) stopSpeech(); else { try{speechSynthesis.cancel();}catch{} }
    state.speech.active=true;
    state.speech.paused=false;
    state.speech.chunks=splitSpeechText(text,340);
    state.speech.index=0;
    state.speech.utterance=null;
    state.speech.retry=0;
    state.speech.selectionOnly=Boolean(selected);
    state.speech.voiceName='';
    const timer=Number(state.speechPrefs.timer||0);
    if(timer>0) state.speech.timer=setTimeout(()=>{stopSpeech();toast(`Leitura parada após ${timer} min.`);},timer*60000);
    $('#speechBar').classList.remove('hidden');
    $('#speechPause').textContent='⏸';
    $('#readerMenu').classList.add('hidden');
    try{speechSynthesis.resume();}catch{}
    speakNextChunk();
  }

  function speakNextChunk(){
    if(!state.speech.active||state.speech.paused)return;
    if(state.speech.pauseTimer){clearTimeout(state.speech.pauseTimer);state.speech.pauseTimer=null;}
    if(state.speech.index>=state.speech.chunks.length){
      if(state.speech.selectionOnly){stopSpeech();toast('Fim da seleção.');return;}
      advanceSpeechTarget().then(advanced=>{if(!advanced){stopSpeech();toast('Fim da leitura em voz alta.');}});
      return;
    }
    const text=state.speech.chunks[state.speech.index];
    const lang=resolveSpeechLang();
    const voices=getSpeechVoices();
    const voice=selectBestVoice(voices,state.speechPrefs.voice,lang);
    const profile=speechProfile(state.speechPrefs.profile);
    const u=new SpeechSynthesisUtterance(text);
    state.speech.utterance=u;
    state.speech.voiceName=voice?.name||'';
    u.lang=voice?.lang||lang;
    u.rate=clamp(Number(state.speechPrefs.rate||.90),.55,1.45);
    u.pitch=clamp(Number(state.speechPrefs.pitch||profile.pitch||1),.75,1.25);
    u.volume=1;
    if(voice)u.voice=voice;
    updateSpeechNow(text,voice);
    armSpeechWatchdog(text);
    u.onstart=()=>{state.speech.retry=0;updateSpeechNow(text,voice);armSpeechWatchdog(text);};
    u.onend=()=>{
      clearSpeechWatchdog();
      if(!state.speech.active)return;
      state.speech.utterance=null;
      state.speech.retry=0;
      state.speech.index++;
      const pause=state.speechPrefs.smartPauses===false?25:speechPauseFor(text,profile.pauseScale);
      state.speech.pauseTimer=setTimeout(()=>{state.speech.pauseTimer=null;speakNextChunk();},pause);
    };
    u.onerror=e=>{
      clearSpeechWatchdog();
      if(!state.speech.active)return;
      if(e.error==='canceled')return;
      if(e.error==='interrupted'&&state.speech.retry<1&&!state.speech.paused){
        state.speech.retry++;
        state.speech.pauseTimer=setTimeout(()=>{state.speech.pauseTimer=null;speakNextChunk();},180);
        return;
      }
      console.warn('speech',e);
      state.speech.utterance=null;
      stopSpeech();
      toast('O Safari interrompeu a voz. Abre 🎧 Voz natural e toca em “Ouvir amostra”.');
    };
    try{speechSynthesis.speak(u);}catch(e){console.warn(e);stopSpeech();toast('Não foi possível iniciar a voz.');}
  }

  function updateSpeechNow(text,voice){
    const label=voice?.name?`${voice.name} · `:'';
    $('#speechNow').textContent=label+text.slice(0,145)+(text.length>145?'…':'');
  }

  function armSpeechWatchdog(text){
    clearSpeechWatchdog();
    const words=Math.max(1,String(text||'').trim().split(/\s+/).length);
    const rate=Math.max(.55,Number(state.speechPrefs.rate||.90));
    const estimated=Math.max(12000,Math.min(50000,(words/(155*rate))*60000+9000));
    state.speech.watchdog=setTimeout(()=>{
      if(!state.speech.active||state.speech.paused)return;
      console.warn('speech watchdog: retrying current chunk');
      try{speechSynthesis.cancel();}catch{}
      state.speech.utterance=null;
      if(state.speech.retry<1){state.speech.retry++;setTimeout(speakNextChunk,220);}else{stopSpeech();toast('A voz ficou bloqueada. Toca novamente em Ler em voz alta.');}
    },estimated);
  }
  function clearSpeechWatchdog(){if(state.speech.watchdog){clearTimeout(state.speech.watchdog);state.speech.watchdog=null;}}

  async function advanceSpeechTarget(){
    if(state.currentBook?.type==='pdf'&&state.pdf&&state.pdfPage<state.pdf.numPages){
      state.pdfPage++;await renderPdfPage({resetTop:true});state.speech.chunks=splitSpeechText(prepareSpeechText(state.currentText),340);state.speech.index=0;state.speech.retry=0;speakNextChunk();return true;
    }
    if(state.currentBook?.type==='epub'&&state.rendition){
      try{await state.rendition.next();await delay(180);updateEpubVisibleText();if(state.currentText){state.speech.chunks=splitSpeechText(prepareSpeechText(state.currentText),340);state.speech.index=0;state.speech.retry=0;speakNextChunk();return true;}}catch{}
    }
    return false;
  }

  function stopSpeech(){
    clearSpeechWatchdog();
    if(state.speech.timer)clearTimeout(state.speech.timer);
    if(state.speech.pauseTimer)clearTimeout(state.speech.pauseTimer);
    state.speech.active=false;
    state.speech.paused=false;
    try{speechSynthesis.cancel();}catch{}
    state.speech={active:false,paused:false,chunks:[],index:0,timer:null,pauseTimer:null,watchdog:null,utterance:null,retry:0,selectionOnly:false,voiceName:''};
    $('#speechBar')?.classList.add('hidden');
  }

  function toggleSpeechPause(){
    if(!state.speech.active)return;
    if(state.speech.paused||speechSynthesis.paused){
      try{speechSynthesis.resume();}catch{}
      state.speech.paused=false;$('#speechPause').textContent='⏸';
      if(!speechSynthesis.speaking&&!state.speech.utterance)speakNextChunk();
    }else{
      try{speechSynthesis.pause();}catch{}
      state.speech.paused=true;$('#speechPause').textContent='▶';clearSpeechWatchdog();
    }
  }

  function prepareSpeechText(text){
    let s=String(text||'').replace(/\u00ad/g,'');
    s=s.replace(/([A-Za-zÀ-ÖØ-öø-ÿ])-[ \t]*\n[ \t]*([a-zà-öø-ÿ])/g,'$1$2');
    s=s.replace(/\r\n?/g,'\n');
    s=s.replace(/[ \t]+/g,' ');
    s=s.replace(/\n{3,}/g,'\n\n');
    s=s.replace(/([^.!?…:;\n])\n\n+/g,'$1.\n\n');
    s=s.replace(/\n+/g,' ');
    s=s.replace(/\s+([,.;:!?])/g,'$1');
    s=s.replace(/([,.;:!?])(?=[A-Za-zÀ-ÖØ-öø-ÿ])/g,'$1 ');
    return s.replace(/\s{2,}/g,' ').trim();
  }

  function splitSpeechText(text,max=340){
    const clean=prepareSpeechText(text);if(!clean)return[];
    const sentences=clean.match(/[^.!?…]+(?:[.!?…]+[”’\"']?|$)/g)||[clean];
    const out=[];let current='';
    const pushCurrent=()=>{const t=current.trim();if(t)out.push(t);current='';};
    for(const raw of sentences){
      let sentence=raw.trim();if(!sentence)continue;
      while(sentence.length>max){
        let cut=sentence.lastIndexOf(';',max);
        if(cut<Math.floor(max*.55))cut=sentence.lastIndexOf(':',max);
        if(cut<Math.floor(max*.55))cut=sentence.lastIndexOf(',',max);
        if(cut<Math.floor(max*.55))cut=sentence.lastIndexOf(' ',max);
        if(cut<90)cut=max;
        const part=sentence.slice(0,cut+1).trim();sentence=sentence.slice(cut+1).trim();
        if(current&&current.length+1+part.length>max)pushCurrent();
        current+=(current?' ':'')+part;pushCurrent();
      }
      if(current&&current.length+1+sentence.length>max)pushCurrent();
      current+=(current?' ':'')+sentence;
      if(/[!?…][”’\"']?$/.test(sentence)||current.length>Math.floor(max*.72))pushCurrent();
    }
    pushCurrent();return out;
  }

  function speechPauseFor(text,scale=1){
    const t=String(text||'').trim();let ms=35;
    if(/[!?][”’\"']?$/.test(t))ms=125;
    else if(/…[”’\"']?$/.test(t))ms=155;
    else if(/\.[”’\"']?$/.test(t))ms=85;
    else if(/[;:][”’\"']?$/.test(t))ms=65;
    else if(/,[”’\"']?$/.test(t))ms=45;
    return Math.round(ms*Number(scale||1));
  }

  function speechProfile(name){
    const profiles={natural:{pitch:1.0,pauseScale:1},audiobook:{pitch:.98,pauseScale:1.22},calm:{pitch:.96,pauseScale:1.38},clear:{pitch:1.02,pauseScale:.78}};
    return profiles[name]||profiles.natural;
  }

  function resolveSpeechLang(){
    const pref=String(state.speechPrefs.language||'pt-PT');
    if(pref&&pref!=='auto')return pref;
    const raw=String(state.currentBook?.language||'pt').trim();
    if(/^pt(?:-|$)/i.test(raw))return /br/i.test(raw)?'pt-BR':'pt-PT';
    if(/^[a-z]{2}-[A-Z]{2}$/.test(raw))return raw;
    if(/^en/i.test(raw))return'en-GB';if(/^es/i.test(raw))return'es-ES';if(/^fr/i.test(raw))return'fr-FR';
    return'pt-PT';
  }

  function getSpeechVoices(){try{return speechSynthesis.getVoices()||[];}catch{return[];}}
  function voiceScore(v,targetLang){
    const lang=String(v.lang||'').toLowerCase(),target=String(targetLang||'pt-PT').toLowerCase(),base=target.split('-')[0];
    const name=String(v.name||'').toLowerCase();let score=0;
    if(lang===target)score+=120;else if(lang.startsWith(base+'-')||lang===base)score+=70;else if(lang.startsWith(base))score+=55;else score-=120;
    if(v.localService)score+=24;if(v.default)score+=5;
    if(/premium/.test(name))score+=70;if(/enhanced|melhorad|improved/.test(name))score+=55;if(/natural|neural/.test(name))score+=50;if(/siri/.test(name))score+=35;if(/compact/.test(name))score-=45;
    return score;
  }
  function rankedSpeechVoices(voices,targetLang){return [...voices].sort((a,b)=>voiceScore(b,targetLang)-voiceScore(a,targetLang)||String(a.name).localeCompare(String(b.name)));}
  function selectBestVoice(voices,preferred,targetLang){
    const saved=preferred&&voices.find(v=>v.voiceURI===preferred);if(saved)return saved;
    const ranked=rankedSpeechVoices(voices,targetLang);return ranked[0]||null;
  }

  async function loadSpeechPrefs(){
    const profile=String(await DB.setting('speechProfile','natural')||'natural');
    const profileDefaults=speechProfile(profile);
    state.speechPrefs={
      voice:String(await DB.setting('speechVoice','')||''),
      rate:Number(await DB.setting('speechRate',.90)||.90),
      pitch:Number(await DB.setting('speechPitch',profileDefaults.pitch)||profileDefaults.pitch),
      timer:Number(await DB.setting('speechTimer',0)||0),
      profile,
      language:String(await DB.setting('speechLanguage','pt-PT')||'pt-PT'),
      smartPauses:(await DB.setting('speechSmartPauses',true))!==false
    };
  }

  function warmSpeechVoices(){
    if(!('speechSynthesis' in window))return;
    try{speechSynthesis.getVoices();speechSynthesis.addEventListener?.('voiceschanged',()=>speechSynthesis.getVoices());}catch{}
  }
  async function getVoicesReady(timeout=850){
    const first=getSpeechVoices();if(first.length)return first;
    return await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;resolve(getSpeechVoices());};const handler=()=>{speechSynthesis.removeEventListener?.('voiceschanged',handler);finish();};speechSynthesis.addEventListener?.('voiceschanged',handler,{once:true});setTimeout(finish,timeout);});
  }

  async function openSpeechSettings(){
    const all=('speechSynthesis' in window)?await getVoicesReady():[];
    const selected=state.speechPrefs.voice||'';
    const lang=state.speechPrefs.language||'pt-PT';
    const ranked=rankedSpeechVoices(all,lang);
    const recommended=ranked[0]?.voiceURI||'';
    const display=ranked.filter(v=>String(v.lang||'').toLowerCase().startsWith(String(lang==='auto'?'pt':lang).slice(0,2).toLowerCase()));
    const source=display.length?display:ranked;
    const opts=source.map(v=>`<option value="${escapeAttr(v.voiceURI)}" ${v.voiceURI===selected?'selected':''}>${v.voiceURI===recommended?'★ ':''}${escapeHtml(v.name)} — ${escapeHtml(v.lang)}${v.localService?' · dispositivo':''}</option>`).join('');
    const rate=Number(state.speechPrefs.rate||.90),pitch=Number(state.speechPrefs.pitch||1),timer=Number(state.speechPrefs.timer||0),profile=String(state.speechPrefs.profile||'natural');
    openModal('Voz natural e temporizador',`<form id="speechForm" class="form-grid">
      <label>Estilo de narração<select name="profile"><option value="natural" ${profile==='natural'?'selected':''}>Natural</option><option value="audiobook" ${profile==='audiobook'?'selected':''}>Audiobook</option><option value="calm" ${profile==='calm'?'selected':''}>Calmo</option><option value="clear" ${profile==='clear'?'selected':''}>Muito claro</option></select></label>
      <label>Idioma<select name="language"><option value="pt-PT" ${lang==='pt-PT'?'selected':''}>Português — Portugal</option><option value="pt-BR" ${lang==='pt-BR'?'selected':''}>Português — Brasil</option><option value="auto" ${lang==='auto'?'selected':''}>Automático pelo livro</option></select></label>
      <label>Voz<select name="voice"><option value="">✨ Automática — escolher a melhor disponível</option>${opts}</select></label>
      <p class="hint">A estrela ★ marca a voz que o MeuLeitor considera mais adequada entre as que o Safari disponibiliza neste iPhone. As vozes locais tendem a responder melhor offline.</p>
      <label>Velocidade <strong id="speechRateLabel">${rate.toFixed(2)}×</strong><input id="speechRateInput" name="rate" type="range" min="0.65" max="1.30" step="0.05" value="${rate}"></label>
      <label>Tom <strong id="speechPitchLabel">${pitch.toFixed(2)}</strong><input id="speechPitchInput" name="pitch" type="range" min="0.85" max="1.15" step="0.01" value="${pitch}"></label>
      <label class="check-row"><input name="smartPauses" type="checkbox" ${state.speechPrefs.smartPauses!==false?'checked':''}> Pausas naturais entre frases</label>
      <label>Temporizador<select name="timer"><option value="0" ${timer===0?'selected':''}>Sem temporizador</option><option value="15" ${timer===15?'selected':''}>15 minutos</option><option value="30" ${timer===30?'selected':''}>30 minutos</option><option value="45" ${timer===45?'selected':''}>45 minutos</option><option value="60" ${timer===60?'selected':''}>60 minutos</option></select></label>
      <button id="autoSpeechVoice" class="secondary" type="button">✨ Selecionar voz recomendada</button>
      <button id="testSpeechVoice" class="secondary" type="button">🔊 Ouvir amostra</button>
      <button class="primary" type="submit">Guardar</button>
      <p class="hint">Sugestão inicial: estilo <strong>Natural</strong>, velocidade <strong>0,90×</strong> e tom <strong>1,00</strong>. Se instalares uma voz melhorada no iPhone e o Safari a disponibilizar, ela aparecerá nesta lista.</p>
    </form>`);
    $('#speechRateInput').oninput=e=>$('#speechRateLabel').textContent=`${Number(e.target.value).toFixed(2)}×`;
    $('#speechPitchInput').oninput=e=>$('#speechPitchLabel').textContent=Number(e.target.value).toFixed(2);
    $('#speechForm [name="profile"]').onchange=e=>{const pr=speechProfile(e.target.value);$('#speechPitchInput').value=String(pr.pitch);$('#speechPitchLabel').textContent=pr.pitch.toFixed(2);};
    $('#autoSpeechVoice').onclick=()=>{const fd=new FormData($('#speechForm'));const target=String(fd.get('language')||'pt-PT');const best=selectBestVoice(getSpeechVoices(),'',target==='auto'?'pt-PT':target);if(best){$('#speechForm [name="voice"]').value=best.voiceURI;toast(`Voz recomendada: ${best.name}`);}else toast('O Safari ainda não apresentou a lista de vozes.');};
    $('#testSpeechVoice').onclick=()=>previewSpeechFromForm();
    $('#speechForm').onsubmit=async e=>{
      e.preventDefault();const fd=new FormData(e.target);
      await DB.setSetting('speechVoice',String(fd.get('voice')||''));
      await DB.setSetting('speechRate',Number(fd.get('rate')||.90));
      await DB.setSetting('speechPitch',Number(fd.get('pitch')||1));
      await DB.setSetting('speechProfile',String(fd.get('profile')||'natural'));
      await DB.setSetting('speechLanguage',String(fd.get('language')||'pt-PT'));
      await DB.setSetting('speechSmartPauses',fd.get('smartPauses')==='on');
      await DB.setSetting('speechTimer',Number(fd.get('timer')||0));
      await loadSpeechPrefs();closeModal();toast('Voz natural configurada.');
    };
  }

  function previewSpeechFromForm(){
    if(!('speechSynthesis'in window)){toast('Voz indisponível neste Safari.');return;}
    const form=$('#speechForm');if(!form)return;const fd=new FormData(form);
    try{speechSynthesis.cancel();}catch{}
    const lang=String(fd.get('language')||'pt-PT')==='auto'?'pt-PT':String(fd.get('language')||'pt-PT');
    const voices=getSpeechVoices();const chosen=selectBestVoice(voices,String(fd.get('voice')||''),lang);
    const profile=speechProfile(String(fd.get('profile')||'natural'));
    const sample='Ao cair da tarde, a luz atravessava a janela devagar. Laura fechou o livro por um instante, respirou fundo e voltou à página onde tinha ficado.';
    const u=new SpeechSynthesisUtterance(sample);u.lang=chosen?.lang||lang;u.rate=Number(fd.get('rate')||.90);u.pitch=Number(fd.get('pitch')||profile.pitch);u.volume=1;if(chosen)u.voice=chosen;
    state.speech.utterance=u;u.onerror=e=>{if(e.error!=='canceled')toast('Não foi possível reproduzir esta voz. Experimenta outra.');};
    try{speechSynthesis.resume();speechSynthesis.speak(u);}catch{toast('Não foi possível iniciar a amostra.');}
  }

  async function ocrCurrentPage(){ if(state.currentBook?.type!=='pdf'||!window.Tesseract)return; showBusy('OCR local: a reconhecer texto…'); try{const canvas=$('#pdfCanvas'); const r=await Tesseract.recognize(canvas,'por+eng',{logger:m=>{if(m.progress)$('#busyText').textContent=`OCR ${Math.round(m.progress*100)}%`;}}); const text=r.data.text.trim(); if(!text){toast('Não foi reconhecido texto.');return;} const old=await DB.get('texts',state.currentBook.id)||{id:state.currentBook.id,text:'',pages:{}};old.pages=old.pages||{};old.pages[state.pdfPage]=text;old.text=Object.values(old.pages).join('\n\n');await DB.put('texts',old);state.currentText=text;if(state.pdfViewMode==='reflow')await renderPdfPage({resetTop:false});toast('OCR guardado no índice local.');}catch(e){console.error(e);toast('OCR indisponível. Na primeira utilização pode ser necessária Internet.');}finally{hideBusy();} }

  async function ensureTextIndex(book){ const cached=await DB.get('texts',book.id); if(cached?.text?.length>20)return cached.text; const f=await DB.get('files',book.id); if(!f)return ''; let text='';
    if(book.type==='pdf'){ const pdf=await pdfjsLib.getDocument({data:await f.blob.arrayBuffer()}).promise; const pages={}; for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i);const tc=await p.getTextContent();pages[i]=tc.items.map(x=>x.str).join(' ');} text=Object.values(pages).join('\n\n');await DB.put('texts',{id:book.id,text,pages}); }
    else if(book.type==='docx'){ const r=await mammoth.extractRawText({arrayBuffer:await f.blob.arrayBuffer()});text=r.value;await DB.put('texts',{id:book.id,text}); }
    else { text=await extractEpubText(f.blob);await DB.put('texts',{id:book.id,text}); }
    return text;
  }
  async function extractEpubText(blob){ const zip=await JSZip.loadAsync(await blob.arrayBuffer()); const names=Object.keys(zip.files).filter(n=>/\.(xhtml|html|htm)$/i.test(n)&&!zip.files[n].dir); let out=[]; for(const n of names){const html=await zip.file(n).async('string');const t=stripHtml(html).replace(/\s+/g,' ').trim();if(t)out.push(t);}return out.join('\n\n'); }

  async function runGlobalSearch(){ const q=$('#globalQuery').value.trim(); if(!q)return; showBusy('A pesquisar na biblioteca…'); try{const mode=$('#searchModes .active')?.dataset.mode||'smart';const results=[];for(const b of state.books){const text=await ensureTextIndex(b);results.push(...searchText(b,text,q,mode).slice(0,5));}results.sort((a,b)=>b.score-a.score);renderSearchResults(results.slice(0,60),'#globalResults',q);}finally{hideBusy();} }
  function searchText(book,text,q,mode='smart'){ if(!text)return[];const nq=normalize(q);const terms=nq.split(/\s+/).filter(x=>x.length>2);const hay=normalize(text);const chunks=chunkText(text,600);return chunks.map((c,i)=>{const nc=normalize(c);let score=0;if(nc.includes(nq))score+=20;for(const t of terms){const hits=(nc.match(new RegExp(escapeReg(t),'g'))||[]).length;score+=hits*3;if(mode==='smart'){const stem=t.slice(0,Math.max(4,t.length-2));if(stem.length>=4)score+=(nc.match(new RegExp(escapeReg(stem),'g'))||[]).length*.7;}}return{book,chunk:c,score,index:i};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score); }
  function renderSearchResults(results,selector,q){const box=$(selector);if(!results.length){box.innerHTML='<div class="empty-state"><p>Não encontrei resultados.</p></div>';return;}box.innerHTML=results.map((r,i)=>`<article class="result-card" data-ri="${i}"><h3>${escapeHtml(r.book.title)}</h3><small>${escapeHtml(r.book.author||r.book.type.toUpperCase())}</small><p>${highlightSnippet(r.chunk,q)}</p></article>`).join('');$$('.result-card',box).forEach((el,i)=>el.addEventListener('click',()=>openBook(results[i].book.id))); }

  async function runScholar(){ const q=$('#scholarQuestion').value.trim(); if(!q)return; showBusy('Scholar: a cruzar as obras…'); try{const all=[];for(const b of state.books){const text=await ensureTextIndex(b);const hits=searchText(b,text,q,'smart').slice(0,3);if(hits.length)all.push({book:b,hits});}renderScholar(all,q);}finally{hideBusy();} }
  function renderScholar(groups,q){const box=$('#scholarResults');if(!groups.length){box.innerHTML='<div class="empty-state"><p>Não encontrei passagens relevantes para esta pergunta.</p></div>';return;}const common=extractCommonTerms(groups.flatMap(g=>g.hits.map(h=>h.chunk)),q);box.innerHTML=`<div class="panel"><h2>Síntese local verificável</h2><p class="hint">Foram encontradas ${groups.reduce((n,g)=>n+g.hits.length,0)} passagens em ${groups.length} obra(s). Conceitos recorrentes: <strong>${escapeHtml(common.join(', ')||'—')}</strong>.</p></div>`+groups.map(g=>`<div class="panel"><h2>${escapeHtml(g.book.title)}</h2><p class="hint">${escapeHtml(g.book.author||'Autor não indicado')}</p>${g.hits.map(h=>`<div class="annotation"><blockquote>${highlightSnippet(h.chunk,q)}</blockquote></div>`).join('')}<button class="secondary scholar-open" data-id="${g.book.id}">Abrir obra</button></div>`).join('');$$('.scholar-open',box).forEach(b=>b.addEventListener('click',()=>openBook(b.dataset.id))); }

  async function showGlobalNotebook(){ const anns=await DB.getAll('annotations');const map=new Map(state.books.map(b=>[b.id,b]));openModal('Caderno de investigação',anns.length?anns.sort((a,b)=>b.createdAt-a.createdAt).map(a=>annotationHtml(a,map.get(a.bookId))).join(''):'<p class="hint">Ainda não existem notas ou destaques.</p>'); }
  function annotationHtml(a,b){return `<div class="annotation"><strong>${escapeHtml(b?.title||'Livro')}</strong><small> · ${new Date(a.createdAt).toLocaleDateString('pt-PT')}</small>${a.quote?`<blockquote>“${escapeHtml(a.quote)}”</blockquote>`:''}${a.text?`<p>${escapeHtml(a.text)}</p>`:''}</div>`;}

  async function editBookInfo(){ const b=state.currentBook; const html=`<form id="bookForm" class="form-grid"><label>Título<input name="title" value="${escapeAttr(b.title)}"></label><label>Autor<input name="author" value="${escapeAttr(b.author||'')}"></label><label>Ano<input name="year" value="${escapeAttr(b.year||'')}"></label><label>Editora<input name="publisher" value="${escapeAttr(b.publisher||'')}"></label><label>Edição<input name="edition" value="${escapeAttr(b.edition||'')}"></label><label>ISBN<input name="isbn" value="${escapeAttr(b.isbn||'')}"></label><label>DOI<input name="doi" value="${escapeAttr(b.doi||'')}"></label><label>Categoria<input name="category" value="${escapeAttr(b.category||'')}"></label><label>Etiquetas (separadas por vírgulas)<input name="tags" value="${escapeAttr((b.tags||[]).join(', '))}"></label><button class="primary" type="submit">Guardar</button><button class="secondary" type="button" id="deleteBookBtn">Eliminar livro</button></form>`;openModal('Dados do livro',html);$('#bookForm').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target);for(const k of ['title','author','year','publisher','edition','isbn','doi','category'])b[k]=String(fd.get(k)||'').trim();b.tags=String(fd.get('tags')||'').split(',').map(x=>x.trim()).filter(Boolean);await DB.put('books',b);$('#readerTitle').textContent=b.title;$('#readerSubtitle').textContent=b.author||b.type.toUpperCase();closeModal();toast('Dados atualizados');};$('#deleteBookBtn').onclick=()=>deleteCurrentBook(); }
  async function deleteCurrentBook(){ if(!confirm('Eliminar este livro e as respetivas notas deste dispositivo?'))return;const id=state.currentBook.id;for(const a of await DB.byIndex('annotations','bookId',id))await DB.del('annotations',a.id);await DB.del('texts',id);await DB.del('files',id);await DB.del('books',id);closeModal();await closeReader();toast('Livro eliminado'); }

  async function renderStats(){ const stats=await DB.getAll('stats');const today=dayKey(new Date());const todayMin=stats.find(s=>s.date===today)?.minutes||0;const goal=Number(await DB.setting('dailyGoal',30));const total=stats.reduce((n,s)=>n+s.minutes,0);const finished=state.books.filter(b=>b.status==='finished').length;const reading=state.books.filter(b=>b.status==='reading').length;$('#statsCards').innerHTML=`<div class="stat-card"><strong>${state.books.length}</strong><span>livros</span></div><div class="stat-card"><strong>${reading}</strong><span>a ler</span></div><div class="stat-card"><strong>${finished}</strong><span>terminados</span></div><div class="stat-card"><strong>${formatMinutes(total)}</strong><span>tempo total</span></div>`;$('#dailyGoalBar').style.width=`${Math.min(100,todayMin/goal*100)}%`;$('#todayReadingLabel').textContent=`Hoje: ${todayMin} min de ${goal} min.`;const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=dayKey(d);days.push({label:d.toLocaleDateString('pt-PT',{weekday:'short'}).replace('.',''),minutes:stats.find(s=>s.date===k)?.minutes||0});}const max=Math.max(goal,...days.map(d=>d.minutes),1);$('#weekChart').innerHTML=days.map(d=>`<div class="day-bar"><i style="height:${Math.max(3,d.minutes/max*100)}px"></i>${escapeHtml(d.label)}</div>`).join(''); }

  async function createBackup(){ if(!window.JSZip){toast('Módulo ZIP indisponível.');return;}showBusy('A criar backup…');try{const zip=new JSZip();const books=await DB.getAll('books'),anns=await DB.getAll('annotations'),texts=await DB.getAll('texts'),stats=await DB.getAll('stats'),settings=await DB.getAll('settings');zip.file('metadata.json',JSON.stringify({version:'6.3',createdAt:new Date().toISOString(),books,annotations:anns,texts,stats,settings},null,2));for(const b of books){const f=await DB.get('files',b.id);if(f?.blob)zip.file(`books/${b.id}.${b.type}`,f.blob);}const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:4}});downloadBlob(blob,`MeuLeitor_backup_${dayKey(new Date())}.zip`);toast('Backup criado');}finally{hideBusy();} }
  async function restoreBackup(file){ if(!file)return; if(!confirm('O restauro vai adicionar/atualizar os livros do backup. Continuar?'))return;showBusy('A restaurar backup…');try{const zip=await JSZip.loadAsync(await file.arrayBuffer());const meta=JSON.parse(await zip.file('metadata.json').async('string'));for(const b of meta.books||[]){await DB.put('books',b);const zf=zip.file(`books/${b.id}.${b.type}`);if(zf)await DB.put('files',{id:b.id,blob:await zf.async('blob')});}for(const x of meta.annotations||[])await DB.put('annotations',x);for(const x of meta.texts||[])await DB.put('texts',x);for(const x of meta.stats||[])await DB.put('stats',x);for(const x of meta.settings||[])await DB.put('settings',x);state.books=await DB.getAll('books');renderLibrary();renderStats();toast('Backup restaurado');}catch(e){console.error(e);toast('Backup inválido ou incompleto.');}finally{hideBusy();$('#restoreInput').value='';} }
  async function exportGlobalNotebook(){ const anns=await DB.getAll('annotations');const books=new Map(state.books.map(b=>[b.id,b]));const md=['# Caderno de investigação — MeuLeitor','',`Exportado em ${new Date().toLocaleString('pt-PT')}`,''];for(const a of anns.sort((a,b)=>a.createdAt-b.createdAt)){const b=books.get(a.bookId);md.push(`## ${b?.title||'Livro'}`,b?.author?`**${b.author}**`:'',a.quote?`> ${a.quote}`:'',a.text||'','');}downloadBlob(new Blob([md.join('\n')],{type:'text/markdown;charset=utf-8'}),`Caderno_MeuLeitor_${dayKey(new Date())}.md`); }

  async function configurePin(){ const current=await DB.setting('pinHash',''); if(current){if(confirm('O bloqueio por PIN está ativo. Desativar?')){await DB.setSetting('pinHash','');$('#pinStatus').textContent='Desativado';toast('PIN desativado');}return;}const p=prompt('Define um PIN (mínimo 4 dígitos/caracteres):');if(!p||p.length<4){toast('PIN demasiado curto.');return;}await DB.setSetting('pinHash',await hashText(p));$('#pinStatus').textContent='Ativado';toast('PIN ativado'); }
  async function checkPin(){ const h=await DB.setting('pinHash','');$('#pinStatus').textContent=h?'Ativado':'Desativado';if(!h)return;for(let i=0;i<3;i++){const p=prompt('PIN do MeuLeitor:');if(p&&await hashText(p)===h)return;}document.body.innerHTML='<div style="padding:60px 24px;text-align:center;font-family:system-ui"><h1>MeuLeitor bloqueado</h1><p>Fecha e volta a abrir a aplicação para tentar novamente.</p></div>';throw new Error('PIN inválido'); }
  async function hashText(s){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');}
  async function requestPersistence(){if(!navigator.storage?.persist){toast('Este Safari não expõe esta opção.');return;}const ok=await navigator.storage.persist();toast(ok?'Armazenamento persistente concedido.':'O sistema não concedeu persistência explícita. Usa backups regulares.');updateStorageInfo();}
  async function updateStorageInfo(){try{const e=await navigator.storage?.estimate?.();if(!e){$('#storageInfo').textContent='Estimativa de armazenamento indisponível.';return;}$('#storageInfo').textContent=`Usado: ${formatBytes(e.usage||0)} de aproximadamente ${formatBytes(e.quota||0)} disponíveis para esta aplicação.`;}catch{$('#storageInfo').textContent='Não foi possível obter a estimativa.';} }


  async function loadReaderPrefs(){state.readerPrefs={fontSize:Number(await DB.setting('readerFontSize',21)||21),lineHeight:Number(await DB.setting('readerLineHeight',1.58)||1.58),margin:Number(await DB.setting('readerMargin',19)||19),theme:String(await DB.setting('readerTheme','paper')||'paper')};applyReaderPrefs();}
  function applyReaderPrefs(){const body=$('#readerBody');if(!body)return;body.dataset.theme=state.readerPrefs.theme;body.style.setProperty('--reader-font-size',`${state.readerPrefs.fontSize}px`);body.style.setProperty('--reader-line-height',String(state.readerPrefs.lineHeight));body.style.setProperty('--reader-margin',`${state.readerPrefs.margin}px`);applyEpubReaderPrefs();}
  function applyEpubReaderPrefs(){if(!state.rendition)return;const p=state.readerPrefs;const bg=p.theme==='dark'?'#171714':p.theme==='sepia'?'#efe2c6':p.theme==='white'?'#ffffff':'#f6f0e4';const fg=p.theme==='dark'?'#e9e5dc':p.theme==='sepia'?'#332b20':'#24211d';try{state.rendition.themes.default({'body':{'font-family':'Georgia, serif !important','font-size':`${p.fontSize}px !important`,'line-height':`${p.lineHeight} !important`,'color':`${fg} !important`,'background':`${bg} !important`,'padding':`0 ${p.margin}px !important`},'p':{'line-height':`${p.lineHeight} !important`},'img':{'max-width':'100% !important','height':'auto !important'}});}catch{}}
  async function changeReaderFont(delta){state.readerPrefs.fontSize=Math.max(14,Math.min(36,state.readerPrefs.fontSize+delta));await DB.setSetting('readerFontSize',state.readerPrefs.fontSize);applyReaderPrefs();}
  function openReaderAppearance(){const p=state.readerPrefs;openModal('Aspeto da leitura',`<form id="appearanceForm" class="form-grid"><div id="appearancePreview" class="reader-appearance-preview">A leitura deve adaptar-se aos teus olhos, e não o contrário.</div><label>Tamanho da letra <strong id="fontSizeLabel">${p.fontSize}px</strong><input id="fontSizeRange" type="range" min="14" max="36" step="1" value="${p.fontSize}"></label><label>Espaçamento <strong id="lineHeightLabel">${p.lineHeight.toFixed(2)}</strong><input id="lineHeightRange" type="range" min="1.25" max="2.05" step="0.05" value="${p.lineHeight}"></label><label>Margens <strong id="marginLabel">${p.margin}px</strong><input id="marginRange" type="range" min="8" max="38" step="1" value="${p.margin}"></label><label>Tema</label><div id="appearanceThemes" class="appearance-themes"><button type="button" data-theme="white">Branco</button><button type="button" data-theme="paper">Papel</button><button type="button" data-theme="sepia">Sépia</button><button type="button" data-theme="dark">Noite</button></div><button class="primary" type="submit">Guardar</button></form>`);const form=$('#appearanceForm'),preview=$('#appearancePreview');let theme=p.theme;const paint=()=>{const fs=Number($('#fontSizeRange').value),lh=Number($('#lineHeightRange').value),mg=Number($('#marginRange').value);$('#fontSizeLabel').textContent=`${fs}px`;$('#lineHeightLabel').textContent=lh.toFixed(2);$('#marginLabel').textContent=`${mg}px`;preview.style.fontSize=`${fs}px`;preview.style.lineHeight=lh;preview.style.paddingLeft=`${Math.min(30,mg)}px`;preview.style.paddingRight=`${Math.min(30,mg)}px`;preview.style.background=theme==='dark'?'#171714':theme==='sepia'?'#efe2c6':theme==='white'?'#fff':'#f6f0e4';preview.style.color=theme==='dark'?'#e9e5dc':theme==='sepia'?'#332b20':'#24211d';$$('#appearanceThemes button').forEach(b=>b.classList.toggle('active',b.dataset.theme===theme));};['#fontSizeRange','#lineHeightRange','#marginRange'].forEach(id=>$(id).oninput=paint);$$('#appearanceThemes button').forEach(b=>b.onclick=()=>{theme=b.dataset.theme;paint();});paint();form.onsubmit=async e=>{e.preventDefault();state.readerPrefs={fontSize:Number($('#fontSizeRange').value),lineHeight:Number($('#lineHeightRange').value),margin:Number($('#marginRange').value),theme};await DB.setSetting('readerFontSize',state.readerPrefs.fontSize);await DB.setSetting('readerLineHeight',state.readerPrefs.lineHeight);await DB.setSetting('readerMargin',state.readerPrefs.margin);await DB.setSetting('readerTheme',state.readerPrefs.theme);applyReaderPrefs();closeModal();toast('Aspeto de leitura guardado.');};}
  async function setPdfViewMode(mode){if(!state.pdf||state.currentBook?.type!=='pdf')return;state.pdfViewMode=mode;await DB.setSetting('pdfViewMode',mode);state.pdfScale=1;updateReaderToolVisibility();await renderPdfPage({resetTop:true});}
  async function changePdfZoom(delta){if(state.currentBook?.type!=='pdf'||state.pdfViewMode!=='original')return;state.pdfScale=Math.max(.55,Math.min(3.2,state.pdfScale+delta));await renderPdfPage({resetTop:false});}
  async function fitPdfWidth(){if(state.currentBook?.type!=='pdf')return;state.pdfScale=1;if(state.pdfViewMode!=='original'){await setPdfViewMode('original');return;}await renderPdfPage({resetTop:false});}
  function updateReaderToolVisibility(){const type=state.currentBook?.type;const isPdf=type==='pdf';$('#pdfModeSwitch')?.classList.toggle('hidden',!isPdf);$('#pdfZoomTools')?.classList.toggle('hidden',!(isPdf&&state.pdfViewMode==='original'));$('#textSizeTools')?.classList.toggle('hidden',isPdf&&state.pdfViewMode==='original');if(isPdf){$('#pdfBookMode')?.classList.toggle('active',state.pdfViewMode==='reflow');$('#pdfOriginalMode')?.classList.toggle('active',state.pdfViewMode==='original');}applyReaderPrefs();}
  function enablePdfDoubleTap(stage){let last=0;stage.ondblclick=()=>{state.pdfScale=state.pdfScale>1.05?1:1.8;renderPdfPage({resetTop:false});};stage.ontouchend=e=>{if(e.changedTouches?.length!==1)return;const now=Date.now();if(now-last<330){e.preventDefault();state.pdfScale=state.pdfScale>1.05?1:1.8;renderPdfPage({resetTop:false});}last=now;};}
  function pdfTextContentToReadable(tc){return pdfTextContentToParagraphs(tc).join('\n\n');}
  function pdfTextContentToParagraphs(tc){
    const source=(tc?.items||[]).filter(i=>String(i.str||'').trim());
    if(!source.length)return[];
    const rows=[];
    for(const it of source){
      const y=Number(it.transform?.[5]||0),x=Number(it.transform?.[4]||0);
      const h=Math.max(1,Math.abs(Number(it.height||it.transform?.[3]||10)));
      const w=Math.max(0,Math.abs(Number(it.width||0)));
      let row=rows.find(r=>Math.abs(r.y-y)<=Math.max(2,Math.min(5,h*.35)));
      if(!row){row={y,x0:x,h,items:[]};rows.push(row);}
      row.items.push({x,width:w,h,text:String(it.str||''),hasEOL:Boolean(it.hasEOL)});
      row.x0=Math.min(row.x0,x);row.h=Math.max(row.h,h);
    }
    rows.sort((a,b)=>b.y-a.y);
    for(const r of rows)r.items.sort((a,b)=>a.x-b.x);
    const lines=rows.map(r=>({y:r.y,x:r.x0,h:r.h,text:joinPdfRowItems(r.items,r.h)})).filter(l=>l.text);
    if(!lines.length)return[];
    const gaps=[];for(let i=1;i<lines.length;i++)gaps.push(Math.abs(lines[i-1].y-lines[i].y));
    const sorted=gaps.filter(Boolean).sort((a,b)=>a-b);const median=sorted.length?sorted[Math.floor(sorted.length/2)]:12;
    const minX=Math.min(...lines.map(l=>l.x));const paras=[];let buf='';
    for(let i=0;i<lines.length;i++){
      const l=lines[i],prev=lines[i-1];const gap=prev?Math.abs(prev.y-l.y):0;
      const indented=l.x>minX+Math.max(8,l.h*.65);
      const heading=l.text.length<80 && (l.text===l.text.toUpperCase()||/^(parte|cap[ií]tulo|chapter|\d+\.?\s*$)/i.test(l.text));
      const breakBefore=i===0||gap>median*1.55||indented||heading;
      if(breakBefore&&buf.trim()){paras.push(cleanPdfParagraph(buf));buf='';}
      if(heading&&buf.trim()){paras.push(cleanPdfParagraph(buf));buf='';}
      if(buf&&/[-‐‑]$/.test(buf)&&/^[a-záàâãéêíóôõúç]/.test(l.text)){
        // Hífen no fim da linha: normalmente é apenas hifenização editorial.
        buf=buf.replace(/[-‐‑]$/,'')+l.text;
      }else{
        buf+=(buf?' ':'')+l.text;
      }
      if(heading){paras.push(cleanPdfParagraph(buf));buf='';}
    }
    if(buf.trim())paras.push(cleanPdfParagraph(buf));
    return paras.map(cleanPdfParagraph).filter(Boolean);
  }
  function joinPdfRowItems(items,rowHeight){
    let out='';let prev=null;
    for(const item of items){
      let text=String(item.text||'').replace(/\u00ad/g,'');
      if(!text)continue;
      const leading=/^\s/.test(text),trailing=/\s$/.test(text);text=text.trim();if(!text)continue;
      if(!prev){out=text;prev={...item,text,trailing};continue;}
      const prevEnd=prev.x+(Number(prev.width)||estimatePdfTextWidth(prev.text,prev.h||rowHeight));
      const gap=Number(item.x)-prevEnd;
      const em=Math.max(3,Math.min(40,(Number(prev.h)||rowHeight||10)));
      const explicitSpace=Boolean(prev.trailing||leading);
      const punctuationTight=/^[,.;:!?%)\]»”’]/.test(text)||/[(/«“‘]$/.test(prev.text);
      const sameWordFragments=/[A-Za-zÀ-ÖØ-öø-ÿ]$/.test(prev.text)&&/^[A-Za-zÀ-ÖØ-öø-ÿ]/.test(text)&&gap<=em*.24;
      const visuallySeparated=gap>em*.28;
      if(explicitSpace || (!punctuationTight && !sameWordFragments && visuallySeparated)) out+=' ';
      out+=text;
      prev={...item,text,trailing};
    }
    return out.replace(/\s+([,.;:!?%)\]»”’])/g,'$1').replace(/([(/«“‘])\s+/g,'$1').replace(/\s+/g,' ').trim();
  }
  function estimatePdfTextWidth(text,h){return String(text||'').length*Math.max(3,Number(h||10))*.48;}
  function cleanPdfParagraph(text){
    return String(text||'')
      .replace(/\u00ad/g,'')
      .replace(/([A-Za-zÀ-ÖØ-öø-ÿ])[-‐‑]\s+([a-zà-öø-ÿ])/g,'$1$2')
      .replace(/\s+([,.;:!?%)\]»”’])/g,'$1')
      .replace(/([(/«“‘])\s+/g,'$1')
      .replace(/\s{2,}/g,' ')
      .trim();
  }
  function textToParagraphs(text){return String(text||'').replace(/\r/g,'').split(/\n\s*\n|(?<=\.)\s{2,}/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);}
  function isPdfHeading(text,i,arr){return text.length<75&&(text===text.toUpperCase()||/^(parte|cap[ií]tulo|chapter)\b/i.test(text)||/^\d{1,3}\.?$/.test(text));}

  function resetReaderViewport(){
    const body=$('#readerBody');const stage=$('#pdfStage');
    const reset=()=>{if(body){body.scrollTop=0;body.scrollLeft=0;}if(stage){stage.scrollTop=0;stage.scrollLeft=0;}};
    reset();requestAnimationFrame(()=>{reset();requestAnimationFrame(reset);});
  }

  function bindWakeLockLifecycle(){
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'&&state.currentBook) scheduleWakeLockReacquire();
    });
    window.addEventListener('pageshow',()=>{if(state.currentBook)scheduleWakeLockReacquire();});
  }
  function scheduleWakeLockReacquire(){
    if(state.wakeLock.retryTimer)clearTimeout(state.wakeLock.retryTimer);
    state.wakeLock.retryTimer=setTimeout(()=>{state.wakeLock.retryTimer=null;void requestReaderWakeLock();},180);
  }
  async function requestReaderWakeLock(){
    if(!state.currentBook||document.visibilityState!=='visible')return false;
    if(!navigator.wakeLock?.request){
      if(!state.wakeLock.unsupportedNotified){state.wakeLock.unsupportedNotified=true;console.info('Screen Wake Lock indisponível neste browser/iOS.');}
      return false;
    }
    if(state.wakeLock.sentinel&&!state.wakeLock.sentinel.released)return true;
    try{
      const sentinel=await navigator.wakeLock.request('screen');state.wakeLock.sentinel=sentinel;
      sentinel.addEventListener('release',()=>{if(state.wakeLock.sentinel===sentinel)state.wakeLock.sentinel=null;});
      return true;
    }catch(e){console.warn('wake lock',e);return false;}
  }
  async function releaseReaderWakeLock(){
    if(state.wakeLock.retryTimer){clearTimeout(state.wakeLock.retryTimer);state.wakeLock.retryTimer=null;}
    const sentinel=state.wakeLock.sentinel;state.wakeLock.sentinel=null;
    if(sentinel&&!sentinel.released){try{await sentinel.release();}catch{}}
  }

  function showHelp(){ openModal('Ajuda e instalação',`<div class="help-copy"><h3>Instalar no iPhone</h3><ol><li>Publica esta pasta num endereço HTTPS (o tutorial incluído usa GitHub Pages gratuito).</li><li>Abre o endereço no <strong>Safari</strong> do iPhone.</li><li>Toca em <strong>Partilhar</strong> e escolhe <strong>Adicionar ao ecrã principal</strong>.</li><li>Se aparecer a opção, ativa <strong>Abrir como aplicação Web</strong> e toca em <strong>Adicionar</strong>.</li><li>Abre o MeuLeitor pelo novo ícone. Na primeira abertura mantém Internet ligada para preparar os módulos offline.</li></ol><h3>Importar livros</h3><p>Toca em <strong>＋</strong> e escolhe PDF, DOCX ou EPUB na app Ficheiros.</p><h3>Leitura tipo Kobo</h3><p>Nos PDF usa <strong>Livro</strong> para refluír o texto e <strong>Original</strong> para ver a página tal como foi criada. Usa <strong>A− / Aa / A+</strong> para ajustar a leitura. No modo Original tens <strong>− / ↔ / +</strong> para zoom.</p><h3>Leitura em voz alta</h3><p>No leitor: <strong>••• → Ler em voz alta</strong>. Em <strong>🎧 Voz natural e temporizador</strong> podes escolher o estilo de narração, a melhor voz disponível, velocidade, tom, pausas naturais e temporizador.</p><h3>Ecrã sempre ligado</h3><p>Enquanto um livro está aberto, o MeuLeitor pede ao iPhone para manter o ecrã acordado. Em Web Apps no ecrã principal, esta função requer iOS/iPadOS 18.4 ou posterior.</p><h3>Segurança</h3><p>Faz backups regulares em <strong>Definições → Criar backup completo</strong>. Os teus livros não são enviados para o GitHub Pages.</p></div>`); }

  function openModal(title,html){$('#modalTitle').textContent=title;$('#modalBody').innerHTML=html;$('#modal').classList.remove('hidden');$('#readerMenu').classList.add('hidden');}
  function closeModal(){ $('#modal').classList.add('hidden'); $('#modalBody').innerHTML=''; }
  function showBusy(t){$('#busyText').textContent=t;$('#busy').classList.remove('hidden');} function hideBusy(){$('#busy').classList.add('hidden');}
  let toastTimer; function toast(t){clearTimeout(toastTimer);$('#toast').textContent=t;$('#toast').classList.remove('hidden');toastTimer=setTimeout(()=>$('#toast').classList.add('hidden'),2500);}
  function normalize(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9à-ÿ\s]/g,' ').replace(/\s+/g,' ').trim();}
  function stripHtml(html){const d=new DOMParser().parseFromString(html,'text/html');return d.body.textContent||'';}
  function sanitizeHtml(html){const d=new DOMParser().parseFromString(html,'text/html');d.querySelectorAll('script,iframe,object,embed,form,meta,link').forEach(x=>x.remove());d.querySelectorAll('*').forEach(el=>[...el.attributes].forEach(a=>{if(/^on/i.test(a.name)||a.name==='srcdoc')el.removeAttribute(a.name);}));return d.body.innerHTML;}
  function escapeHtml(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));} function escapeAttr(s){return escapeHtml(s).replace(/'/g,'&#39;');}
  function escapeReg(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  function chunkText(t,size=600){const clean=String(t||'').replace(/\s+/g,' ').trim();const out=[];for(let i=0;i<clean.length;i+=size-100)out.push(clean.slice(i,i+size));return out;}
  function highlightSnippet(text,q){let s=escapeHtml(text.slice(0,650));for(const term of normalize(q).split(/\s+/).filter(x=>x.length>3).slice(0,6)){try{s=s.replace(new RegExp(`(${escapeReg(term)})`,'ig'),'<mark>$1</mark>');}catch{}}return s+'…';}
  function extractCommonTerms(chunks,q){const stop=new Set('para com uma umas uns dos das que por como mais menos sobre entre muito esta este esse essa seus suas não sim aos nas nos pela pelo foi sao ser ter tem têm dos das'.split(' '));const qset=new Set(normalize(q).split(' '));const freq={};for(const c of chunks){for(const w of normalize(c).split(' ')){if(w.length<5||stop.has(w)||qset.has(w))continue;freq[w]=(freq[w]||0)+1;}}return Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>x[0]);}
  function debounce(fn,ms){let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms);};}
  function clamp(n,min,max){return Math.max(min,Math.min(max,n));}
  function dayKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function formatMinutes(m){if(m<60)return`${m} min`;return`${Math.floor(m/60)}h ${m%60}m`;}
  function formatBytes(n){if(!n)return'0 B';const u=['B','KB','MB','GB'];const i=Math.min(3,Math.floor(Math.log(n)/Math.log(1024)));return`${(n/1024**i).toFixed(i?1:0)} ${u[i]}`;}
  function downloadBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);}
  function delay(ms){return new Promise(r=>setTimeout(r,ms));}
  function blobToDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});}
})();
