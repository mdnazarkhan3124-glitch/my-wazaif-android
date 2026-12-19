(function(){
  const DB='my-wazaif-quran', STORE='pdf', KEY='main';
  const PAGE_KEY='my_wazaif_quran_page';
  const $=id=>document.getElementById(id);
  let pdf=null,page=1,zoomFactor=1,rendering=false,pending=false;

  if(window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.js';

  function status(message){const el=$('quranStatus');if(el)el.textContent=message;}
  function openDB(){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB,1);
      request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }
  async function saveFile(file){
    const db=await openDB();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite');
      tx.objectStore(STORE).put(file,KEY);
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }
  async function loadFile(){
    const db=await openDB();
    const value=await new Promise((resolve,reject)=>{
      const request=db.transaction(STORE).objectStore(STORE).get(KEY);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    db.close();return value;
  }
  async function removeFile(){
    const db=await openDB();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite');
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }
  function syncReadingMode(){
    const pane=$('view-quran');
    document.body.classList.toggle('quran-reading',!!pane&&pane.classList.contains('active'));
  }
  async function render(){
    if(!pdf)return;
    if(rendering){pending=true;return;}
    rendering=true;
    try{
      const pdfPage=await pdf.getPage(page);
      const base=pdfPage.getViewport({scale:1});
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const canvas=$('quranCanvas'),wrap=$('quranCanvasWrap');
      const availableWidth=Math.max(240,(wrap&&wrap.clientWidth?wrap.clientWidth:window.innerWidth)-16);
      const fitScale=availableWidth/base.width;
      const cssScale=fitScale*zoomFactor;
      const viewport=pdfPage.getViewport({scale:cssScale*dpr});
      const ctx=canvas.getContext('2d');
      canvas.width=Math.floor(viewport.width);
      canvas.height=Math.floor(viewport.height);
      canvas.style.width=Math.round(base.width*cssScale)+'px';
      canvas.style.height=Math.round(base.height*cssScale)+'px';
      await pdfPage.render({canvasContext:ctx,viewport}).promise;
      $('quranPageLabel').textContent=page+' / '+pdf.numPages;
      $('quranPrev').disabled=page<=1;
      $('quranNext').disabled=page>=pdf.numPages;
      localStorage.setItem(PAGE_KEY,String(page));
    }catch(error){status('صفحہ کھولنے میں مسئلہ: '+error.message);}
    finally{rendering=false;if(pending){pending=false;render();}}
  }
  function showPdf(documentRef){
    pdf=documentRef;
    page=Math.max(1,Math.min(Number(localStorage.getItem(PAGE_KEY))||1,pdf.numPages));
    $('quranControls').style.display='flex';
    $('quranCanvasWrap').style.display='block';
    $('quranDeleteBtn').style.display='none';
    status('15 سطری حافظی قرآن تیار ہے۔ کل صفحات: '+pdf.numPages+' — اب آف لائن بھی دستیاب ہے۔');
    render();
  }
  async function loadBundledQuran(){
    status('15 سطری حافظی قرآن کھل رہا ہے…');
    const task=pdfjsLib.getDocument({url:'./assets/quran.pdf',disableAutoFetch:false,disableStream:false});
    const documentRef=await task.promise;
    showPdf(documentRef);
  }
  async function useSavedQuran(){
    const saved=await loadFile();
    if(!saved)return false;
    const bytes=await saved.arrayBuffer();
    const documentRef=await pdfjsLib.getDocument({data:bytes}).promise;
    showPdf(documentRef);
    $('quranDeleteBtn').style.display='block';
    return true;
  }
  function bindControls(){
    $('quranPrev').addEventListener('click',()=>{if(page>1){page--;render();}});
    $('quranNext').addEventListener('click',()=>{if(pdf&&page<pdf.numPages){page++;render();}});
    $('quranZoomIn').addEventListener('click',()=>{zoomFactor=Math.min(2.4,zoomFactor+.2);render();});
    $('quranZoomOut').addEventListener('click',()=>{zoomFactor=Math.max(.7,zoomFactor-.2);render();});
    $('quranZoomReset').addEventListener('click',()=>{zoomFactor=1;render();});
    $('quranDeleteBtn').addEventListener('click',async()=>{
      try{await removeFile();pdf=null;$('quranControls').style.display='none';$('quranCanvasWrap').style.display='none';$('quranDeleteBtn').style.display='none';status('محفوظ PDF ہٹا دی گئی ہے۔');}
      catch(error){status('فائل ہٹانے میں مسئلہ: '+error.message);}
    });
    let touchStartX=0;
    $('quranCanvasWrap').addEventListener('touchstart',event=>{touchStartX=event.changedTouches[0].clientX;},{passive:true});
    $('quranCanvasWrap').addEventListener('touchend',event=>{
      const delta=event.changedTouches[0].clientX-touchStartX;
      if(Math.abs(delta)>65){if(delta<0&&page<pdf.numPages)page++;else if(delta>0&&page>1)page--;render();}
    },{passive:true});
    window.addEventListener('resize',()=>{if(pdf)render();});
  }
  document.addEventListener('DOMContentLoaded',async()=>{
    if(!$('quranCanvas')||!window.pdfjsLib)return;
    bindControls();
    syncReadingMode();
    const pane=$('view-quran');
    if(pane)new MutationObserver(syncReadingMode).observe(pane,{attributes:true,attributeFilter:['class']});
    try{await loadBundledQuran();}
    catch(error){
      console.error('Bundled Hafizi Quran failed:',error);
      try{if(await useSavedQuran())return;}
      catch(savedError){console.error('Saved Quran fallback failed:',savedError);}
      status('قرآن فائل APK میں نہیں ملی۔ براہِ کرم نئی APK بننے کے بعد انسٹال کریں۔');
    }
  });
})();