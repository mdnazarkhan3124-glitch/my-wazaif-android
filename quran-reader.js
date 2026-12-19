(function(){
  const DB='my-wazaif-quran', STORE='pdf', KEY='main';
  const $=id=>document.getElementById(id);
  let pdf=null,page=1,zoomFactor=1,rendering=false,pending=null;
  if(window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.js';
  function status(s){const el=$('quranStatus');if(el)el.textContent=s;}
  function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
  async function saveFile(file){const db=await openDB();await new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(file,KEY);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});db.close();}
  async function loadFile(){const db=await openDB();const value=await new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).get(KEY);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});db.close();return value;}
  async function removeFile(){const db=await openDB();await new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(KEY);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});db.close();}
  async function render(){
    if(!pdf)return;if(rendering){pending=true;return;}rendering=true;
    try{const p=await pdf.getPage(page);const base=p.getViewport({scale:1});const dpr=Math.min(window.devicePixelRatio||1,2.25);const fitScale=(window.innerWidth||base.width)/base.width;const v=p.getViewport({scale:fitScale*dpr*zoomFactor});const c=$('quranCanvas'),ctx=c.getContext('2d');c.width=Math.floor(v.width);c.height=Math.floor(v.height);await p.render({canvasContext:ctx,viewport:v}).promise;
      $('quranPageLabel').textContent=page+' / '+pdf.numPages;$('quranPrev').disabled=page<=1;$('quranNext').disabled=page>=pdf.numPages;localStorage.setItem('my_wazaif_quran_page',String(page));
    }catch(e){status('صفحہ کھولنے میں مسئلہ: '+e.message);}finally{rendering=false;if(pending){pending=false;render();}}
  }
  function showPdf(doc, savedLabel){
    pdf=doc;page=Math.min(Number(localStorage.getItem('my_wazif_quran_page'))||1,pdf.numPages);
    document.body.classList.add('quran-reading');
    $('quranControls').style.display='flex';$('quranCanvasWrap').style.display='block';
    $('quranDeleteBtn').style.display=savedLabel==='saved'?'block':'none';
    status('قرآن ایپ میں شامل ہے اور آف لائن دستیاب ہے۔ کل صفحات: '+pdf.numPages);render();
  }
  async function useFile(file){
    if(!file||(!file.type.includes('pdf')&&!file.name.toLowerCase().endsWith('.pdf'))){status('براہِ کرم PDF فائل منتخب کریں۔');return;}
    status('PDF محفوظ ہو رہی ہے…');try{await saveFile(file);const bytes=await file.arrayBuffer();const doc=await pdfjsLib.getDocument({data:bytes}).promise;showPdf(doc,'saved');}catch(e){status('PDF نہیں کھل سکی: '+e.message);}
  }
  async function loadBundledQuran(){
    status('ایپ میں محفوظ مکمل قرآن کھل رہا ہے…');
    const response=await fetch('./assets/quran.pdf',{cache:'no-store'});
    if(!response.ok) throw new Error('APK میں قرآن PDF نہیں ملی ('+response.status+')');
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength<1000 || new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-') throw new Error('ایپ میں موجود قرآن فائل درست PDF نہیں ہے۔');
    const doc=await pdfjsLib.getDocument({data:bytes}).promise;
    showPdf(doc,'bundled');
  }
  document.addEventListener('DOMContentLoaded',async()=>{
    if(!$('quranCanvas')||!window.pdfjsLib){status('قرآن ریڈر تیار نہیں۔');return;}
    try{
      await loadBundledQuran();
    }catch(e){
      console.error('Bundled Quran failed:',e);
      try{
        const saved=await loadFile();
        if(saved){const bytes=await saved.arrayBuffer();const doc=await pdfjsLib.getDocument({data:bytes}).promise;showPdf(doc,'saved');return;}
      }catch(savedError){console.error('Saved Quran fallback failed:',savedError);}
      status('قرآن APK سے نہیں کھل سکا: '+e.message+' براہِ کرم نئی APK انسٹال کریں۔');
    }
    $('quranPrev').addEventListener('click',()=>{if(page>1){page--;render();}});
    $('quranNext').addEventListener('click',()=>{if(pdf&&page<pdf.numPages){page++;render();}});
    $('quranZoomIn').addEventListener('click',()=>{zoomFactor=Math.min(2.5,zoomFactor+.2);render();});
    $('quranZoomOut').addEventListener('click',()=>{zoomFactor=Math.max(.7,zoomFactor-.2);render();});
    $('quranZoomReset').addEventListener('click',()=>{zoomFactor=1;render();});
    $('quranDeleteBtn').addEventListener('click',async()=>{await removeFile();pdf=null;$('quranControls').style.display='none';$('quranCanvasWrap').style.display='none';$('quranDeleteBtn').style.display='none';status('محفوظ PDF ہٹا دی گئی ہے۔');});
  });
})();
