(function(){
  const DB='my-wazaif-quran', STORE='pdf', KEY='main';
  const PAGE_KEY='my_wazaif_quran_page';
  const $=id=>document.getElementById(id);
  let pdf=null,page=1,zoomFactor=1,rendering=false,pending=false;

  if(window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.js';

  const GOAL_KEY='my_wazaif_quran_goal_v1';
  const NOTIF_BASE=6500, NOTIF_CHANNEL='quran-reading-reminders-v1';
  const DEFAULT_GOAL={target:20,custom:20,start:'08:00',interval:2,enabled:true,days:{}};
  function todayKey(date=new Date()){return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');}
  function getGoal(){try{return Object.assign({},DEFAULT_GOAL,JSON.parse(localStorage.getItem(GOAL_KEY)||'{}'));}catch(e){return {...DEFAULT_GOAL};}}
  function saveGoal(g){localStorage.setItem(GOAL_KEY,JSON.stringify(g));}
  function goalTarget(g){return g.target==='custom'?Math.max(1,Math.min(100,Number(g.custom)||20)):Number(g.target)||20;}
  function todayProgress(g){const day=g.days[todayKey()]||{pages:[],done:false};return day;}
  function updateGoalUI(){
    const g=getGoal(),day=todayProgress(g),target=goalTarget(g);
    const progress=$('quranGoalProgress');
    if(progress)progress.textContent=day.done?'ماشاءاللہ! آج کا ہدف مکمل ہوگیا۔':('آج کی پیش رفت: '+day.pages.length+' / '+target+' صفحات');
    const pageLabel=$('quranPageLabel');
    const mark=$('quranMarkPageRead');
    if(mark){const done=day.pages.includes(page);mark.disabled=done||day.done;mark.textContent=done?'✓ یہ صفحہ پہلے ہی شمار ہوچکا ہے':'✓ یہ صفحہ پڑھ لیا';}
    const statusEl=$('quranReminderStatus');
    if(statusEl)statusEl.textContent=g.enabled?'یاد دہانی آن ہے؛ ہدف مکمل ہونے پر آج کی باقی اطلاعات رک جائیں گی۔':'قرآن کی یاد دہانی بند ہے۔';
  }
  function nativeNotifications(){return window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.LocalNotifications;}
  async function cancelTodayReminders(date=new Date()){
    const plugin=nativeNotifications();if(!plugin)return;
    const offset=Math.round((new Date(date.getFullYear(),date.getMonth(),date.getDate())-new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()))/86400000);
    const ids=Array.from({length:10},(_,i)=>({id:NOTIF_BASE+offset*10+i}));
    try{await plugin.cancel({notifications:ids});}catch(e){console.warn('Quran reminder cancellation failed',e);}
  }
  async function scheduleQuranReminders(ask=false){
    const plugin=nativeNotifications(),g=getGoal();
    if(!plugin)return {ok:false,message:'اس APK میں Android نوٹیفکیشن سروس دستیاب نہیں۔'};
    try{
      let permission=await plugin.checkPermissions();
      if(permission.display!=='granted'&&ask)permission=await plugin.requestPermissions();
      if(permission.display!=='granted')return {ok:false,message:'قرآن یاد دہانی کے لیے فون کی Notifications اجازت دیں۔'};
      if(ask&&plugin.checkExactNotificationSetting){
        let exact=await plugin.checkExactNotificationSetting();
        if(exact.exact_alarm!=='granted'&&plugin.changeExactNotificationSetting){await plugin.changeExactNotificationSetting();exact=await plugin.checkExactNotificationSetting();}
        if(exact.exact_alarm!=='granted')return {ok:false,message:'درست وقت کی اطلاع کے لیے Alarms & reminders کی اجازت آن کریں۔'};
      }
      await plugin.createChannel({id:NOTIF_CHANNEL,name:'قرآن پڑھنے کی یاد دہانی',description:'روزانہ قرآن پڑھنے کے ہدف کی آواز کے ساتھ یاد دہانی',importance:5,visibility:1,vibration:true});
      const allIds=Array.from({length:70},(_,i)=>({id:NOTIF_BASE+i}));
      await plugin.cancel({notifications:allIds});
      if(!g.enabled)return {ok:true,count:0};
      const notifications=[],interval=Math.max(1,Math.min(6,Number(g.interval)||2));
      const [sh,sm]=(g.start||'08:00').split(':').map(Number);
      const now=new Date(),today=todayKey();
      for(let d=0;d<7;d++){
        const date=new Date(now.getFullYear(),now.getMonth(),now.getDate()+d);
        const key=todayKey(date),day=g.days[key]||{pages:[],done:false};
        if(day.done)continue;
        const first=new Date(date.getFullYear(),date.getMonth(),date.getDate(),sh||8,sm||0,0,0);
        for(let slot=0;slot<10;slot++){
          const at=new Date(first.getTime()+slot*interval*3600000);
          if(at.getHours()>=22)break;
          if(at<=now)continue;
          const id=NOTIF_BASE+d*10+slot;
          notifications.push({id,title:'قرآن پڑھنے کا وقت 📖',body:'آج کا ہدف: '+goalTarget(g)+' صفحات۔ آخری محفوظ صفحہ: '+(Number(localStorage.getItem(PAGE_KEY))||1)+'۔ ہدف مکمل ہونے تک وقفے وقفے سے یاد دہانی آئے گی۔',schedule:{at,allowWhileIdle:true},channelId:NOTIF_CHANNEL,autoCancel:true});
        }
      }
      if(notifications.length)await plugin.schedule({notifications});
      return {ok:true,count:notifications.length};
    }catch(error){console.error('Quran reminder scheduling failed',error);return {ok:false,message:'قرآن یاد دہانی شیڈول نہیں ہو سکی: '+(error&&error.message?error.message:'نامعلوم خرابی')};}
  }
  function bindGoalControls(){
    const g=getGoal();
    $('quranGoalSelect').value=String(g.target);
    $('quranCustomPages').value=String(g.custom||20);
    $('quranReminderStart').value=g.start||'08:00';
    $('quranReminderInterval').value=String(g.interval||2);
    $('quranReminderEnabled').checked=g.enabled!==false;
    $('quranGoalSelect').addEventListener('change',()=>{$('quranCustomWrap').style.display=$('quranGoalSelect').value==='custom'?'block':'none';});
    $('quranGoalSelect').dispatchEvent(new Event('change'));
    $('quranMarkPageRead').addEventListener('click',async()=>{
      const current=getGoal(),key=todayKey(),day=current.days[key]||{pages:[],done:false};
      if(day.done||day.pages.includes(page))return;
      day.pages.push(page);day.pages.sort((a,b)=>a-b);
      if(day.pages.length>=goalTarget(current)){day.done=true;}
      current.days[key]=day;saveGoal(current);updateGoalUI();
      if(day.done){await cancelTodayReminders();const st=$('quranReminderStatus');if(st)st.textContent='ماشاءاللہ! ہدف مکمل ہوگیا؛ آج کی باقی یاد دہانیاں بند کردی گئیں۔';}
      else scheduleQuranReminders(false);
    });
    $('saveQuranGoalBtn').addEventListener('click',async()=>{
      const current=getGoal();
      current.target=$('quranGoalSelect').value;
      current.custom=Math.max(1,Math.min(100,Number($('quranCustomPages').value)||20));
      current.start=$('quranReminderStart').value||'08:00';
      current.interval=Number($('quranReminderInterval').value)||2;
      current.enabled=$('quranReminderEnabled').checked;
      const today=todayKey(),todayData=current.days[today]||{pages:[],done:false};
      todayData.done=todayData.pages.length>=goalTarget(current);current.days[today]=todayData;
      saveGoal(current);
      const result=await scheduleQuranReminders(true);
      updateGoalUI();
      $('quranReminderStatus').textContent=result.ok?(result.count?'یاد دہانی محفوظ ہوگئی؛ '+result.count+' اطلاعات شیڈول ہوئیں۔':'یاد دہانی بند ہے یا آج کا ہدف مکمل ہے۔'):result.message;
    });
    updateGoalUI();
    scheduleQuranReminders(false);
  }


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
      const availableWidth=Math.max(240,(wrap&&wrap.clientWidth?wrap.clientWidth:window.innerWidth));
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
      updateGoalUI();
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
    bindGoalControls();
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