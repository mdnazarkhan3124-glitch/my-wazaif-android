(function(){
  const DB='my-wazaif-quran', STORE='pdf', KEY='main';
  const $=id=>document.getElementById(id);
  let pdf=null,page=1,scale=1.15,rendering=false,pending=null;
  if(window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.js';
  function status(s){const el=$('quranStatus');if(el)el.textContent=s;}
  function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
  async function saveFile(file){const db=await openDB();await new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(file,KEY);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});db.close();}
  async function loadFile(){const db=await openDB();const value=await new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).get(KEY);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});db.close();return value;}
  async function removeFile(){const db=await openDB();await new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(KEY);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});db.close();}
  async function render(){
    if(!pdf)return;if(rendering){pending=true;return;}rendering=true;
    try{const p=await pdf.getPage(page),v=p.getViewport({scale});const c=$('quranCanvas'),ctx=c.getContext('2d');c.width=Math.floor(v.width);c.height=Math.floor(v.height);await p.render({canvasContext:ctx,viewport:v}).promise;
      $('quranPageLabel').textContent=page+' / '+pdf.numPages;$('quranPrev').disabled=page<=1;$('quranNext').disabled=page>=pdf.numPages;localStorage.setItem('my_wazaif_quran_page',String(page));
    }catch(e){status('صفحہ کھولنے میں مسئلہ: '+e.message);}finally{rendering=false;if(pending){pending=false;render();}}
  }
  function showPdf(doc, savedLabel){
    pdf=doc;page=Math.min(Number(localStorage.getItem('my_wazif_quran_page'))||1,pdf.numPages);
    $('quranControls').style.display='flex';$('quranCanvasWrap').style.display='block';
    $('quranDeleteBtn').style.display=savedLabel==='saved'?'block':'none';
    status('قرآن ایپ میں شامل ہے اور آف لائن دستیاب ہے۔ کل صفحات: '+pdf.numPages);render();
  }
  async function useFile(file){
    if(!file||(!file.type.includes('pdf')&&!file.name.toLowerCase().endsWith('.pdf'))){status('براہِ کرم PDF فائل منتخب کریں۔');return;}
    status('PDF محفوظ ہو رہی ہے…');try{await saveFile(file);const bytes=await file.arrayBuffer();const doc=await pdfjsLib.getDocument({data:bytes}).promise;showPdf(doc,'saved');}catch(e){status('PDF نہیں کھل سکی: '+e.message);}
  }
  async function loadBundledQuran(){
    status('ایپ میں شامل قرآن کھل رہا ہے…');
    const doc=await pdfjsLib.getDocument({url:'./assets/quran.pdf'}).promise;
    showPdf(doc,'bundled');
  }
  document.addEventListener('DOMContentLoaded',async()=>{
    if(!$('quranChooseBtn'))return;
    $('quranChooseBtn').addEventListener('click',()=>$('quranFileInput').click());
    $('quranFileInput').addEventListener('change',e=>useFile(e.target.files[0]));
    $('quranDownloadBtn').addEventListener('click',()=>window.open('https://mydeenguide.com/quran/file/indopak15-nastaleeq-pdf?download=1','_system'));
    $('quranPrev').addEventListener('click',()=>{if(page>1){page--;render();}});
    $('quranNext').addEventListener('click',()=>{if(pdf&&page<pdf.numPages){page++;render();}});
    $('quranZoomIn').addEventListener('click',()=>{scale=Math.min(2.5,scale+.2);render();});
    $('quranZoomOut').addEventListener('click',()=>{scale=Math.max(.6,scale-.2);render();});
    $('quranZoomReset').addEventListener('click',()=>{scale=1.15;render();});
    $('quranDeleteBtn').addEventListener('click',async()=>{await removeFile();pdf=null;$('quranControls').style.display='none';$('quranCanvasWrap').style.display='none';$('quranDeleteBtn').style.display='none';status('محفوظ PDF ہٹا دی گئی ہے۔');});
    try{const saved=await loadFile();if(saved)await useFile(saved);else await loadBundledQuran();}catch(e){status('قرآن لوڈ نہیں ہو سکا: '+e.message);}
  });
})();