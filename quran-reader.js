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


const QURAN_OFFSET=3;
const PARA_PAGES=[1,22,42,62,82,102,122,142,162,182,202,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
const SURAH_LIST=[
{n:1,ar:"الفاتحة",ur:"الفاتحہ",p:1},{n:2,ar:"البقرة",ur:"البقرہ",p:2},{n:3,ar:"آل عمران",ur:"آلِ عمران",p:50},{n:4,ar:"النساء",ur:"النساء",p:77},{n:5,ar:"المائدة",ur:"المائدہ",p:106},{n:6,ar:"الأنعام",ur:"الانعام",p:128},{n:7,ar:"الأعراف",ur:"الاعراف",p:151},{n:8,ar:"الأنفال",ur:"الانفال",p:177},{n:9,ar:"التوبة",ur:"التوبہ",p:187},{n:10,ar:"يونس",ur:"یونس",p:208},{n:11,ar:"هود",ur:"ہود",p:221},{n:12,ar:"يوسف",ur:"یوسف",p:235},{n:13,ar:"الرعد",ur:"الرعد",p:249},{n:14,ar:"إبراهيم",ur:"ابراہیم",p:255},{n:15,ar:"الحجر",ur:"الحجر",p:262},{n:16,ar:"النحل",ur:"النحل",p:267},{n:17,ar:"الإسراء",ur:"الاسراء",p:282},{n:18,ar:"الكهف",ur:"الکہف",p:293},{n:19,ar:"مريم",ur:"مریم",p:305},{n:20,ar:"طه",ur:"طٰہٰ",p:312},{n:21,ar:"الأنبياء",ur:"الانبیاء",p:322},{n:22,ar:"الحج",ur:"الحج",p:332},{n:23,ar:"المؤمنون",ur:"المومنون",p:342},{n:24,ar:"النور",ur:"النور",p:350},{n:25,ar:"الفرقان",ur:"الفرقان",p:359},{n:26,ar:"الشعراء",ur:"الشعراء",p:367},{n:27,ar:"النمل",ur:"النمل",p:377},{n:28,ar:"القصص",ur:"القصص",p:385},{n:29,ar:"العنكبوت",ur:"العنکبوت",p:396},{n:30,ar:"الروم",ur:"الروم",p:404},{n:31,ar:"لقمان",ur:"لقمان",p:411},{n:32,ar:"السجدة",ur:"السجدہ",p:415},{n:33,ar:"الأحزاب",ur:"الاحزاب",p:418},{n:34,ar:"سبأ",ur:"سبا",p:428},{n:35,ar:"فاطر",ur:"فاطر",p:434},{n:36,ar:"يس",ur:"یٰسٓ",p:440},{n:37,ar:"الصافات",ur:"الصافات",p:446},{n:38,ar:"ص",ur:"ص",p:453},{n:39,ar:"الزمر",ur:"الزمر",p:458},{n:40,ar:"غافر",ur:"غافر",p:467},{n:41,ar:"فصلت",ur:"فصلت",p:477},{n:42,ar:"الشورى",ur:"الشوریٰ",p:483},{n:43,ar:"الزخرف",ur:"الزخرف",p:489},{n:44,ar:"الدخان",ur:"الدخان",p:496},{n:45,ar:"الجاثية",ur:"الجاثیہ",p:499},{n:46,ar:"الأحقاف",ur:"الاحقاف",p:502},{n:47,ar:"محمد",ur:"محمد",p:507},{n:48,ar:"الفتح",ur:"الفتح",p:511},{n:49,ar:"الحجرات",ur:"الحجرات",p:515},{n:50,ar:"ق",ur:"ق",p:518},{n:51,ar:"الذاريات",ur:"الذاریات",p:520},{n:52,ar:"الطور",ur:"الطور",p:523},{n:53,ar:"النجم",ur:"النجم",p:526},{n:54,ar:"القمر",ur:"القمر",p:528},{n:55,ar:"الرحمن",ur:"الرحمٰن",p:531},{n:56,ar:"الواقعة",ur:"الواقعہ",p:534},{n:57,ar:"الحديد",ur:"الحدید",p:537},{n:58,ar:"المجادلة",ur:"المجادلہ",p:542},{n:59,ar:"الحشر",ur:"الحشر",p:545},{n:60,ar:"الممتحنة",ur:"الممتحنہ",p:549},{n:61,ar:"الصف",ur:"الصف",p:551},{n:62,ar:"الجمعة",ur:"الجمعہ",p:553},{n:63,ar:"المنافقون",ur:"المنافقون",p:554},{n:64,ar:"التغابن",ur:"التغابن",p:556},{n:65,ar:"الطلاق",ur:"الطلاق",p:558},{n:66,ar:"التحريم",ur:"التحریم",p:560},{n:67,ar:"الملك",ur:"الملک",p:562},{n:68,ar:"القلم",ur:"القلم",p:564},{n:69,ar:"الحاقة",ur:"الحاقہ",p:566},{n:70,ar:"المعارج",ur:"المعارج",p:568},{n:71,ar:"نوح",ur:"نوح",p:570},{n:72,ar:"الجن",ur:"الجن",p:572},{n:73,ar:"المزمل",ur:"المزمل",p:574},{n:74,ar:"المدثر",ur:"المدثر",p:575},{n:75,ar:"القيامة",ur:"القیامہ",p:577},{n:76,ar:"الإنسان",ur:"الدہر",p:578},{n:77,ar:"المرسلات",ur:"المرسلات",p:580},{n:78,ar:"النبأ",ur:"النبا",p:582},{n:79,ar:"النازعات",ur:"النازعات",p:583},{n:80,ar:"عبس",ur:"عبس",p:585},{n:81,ar:"التكوير",ur:"التکویر",p:586},{n:82,ar:"الانفطار",ur:"الانفطار",p:587},{n:83,ar:"المطففين",ur:"المطففین",p:587},{n:84,ar:"الانشقاق",ur:"الانشقاق",p:589},{n:85,ar:"البروج",ur:"البروج",p:590},{n:86,ar:"الطارق",ur:"الطارق",p:591},{n:87,ar:"الأعلى",ur:"الاعلیٰ",p:591},{n:88,ar:"الغاشية",ur:"الغاشیہ",p:592},{n:89,ar:"الفجر",ur:"الفجر",p:593},{n:90,ar:"البلد",ur:"البلد",p:594},{n:91,ar:"الشمس",ur:"الشمس",p:595},{n:92,ar:"الليل",ur:"اللیل",p:595},{n:93,ar:"الضحى",ur:"الضحیٰ",p:596},{n:94,ar:"الشرح",ur:"الم نشرح",p:596},{n:95,ar:"التين",ur:"التین",p:597},{n:96,ar:"العلق",ur:"العلق",p:597},{n:97,ar:"القدر",ur:"القدر",p:598},{n:98,ar:"البينة",ur:"البینہ",p:598},{n:99,ar:"الزلزلة",ur:"الزلزلہ",p:599},{n:100,ar:"العاديات",ur:"العادیات",p:599},{n:101,ar:"القارعة",ur:"القارعہ",p:600},{n:102,ar:"التكاثر",ur:"التکاثر",p:600},{n:103,ar:"العصر",ur:"العصر",p:601},{n:104,ar:"الهمزة",ur:"الہمزہ",p:601},{n:105,ar:"الفيل",ur:"الفیل",p:601},{n:106,ar:"قريش",ur:"قریش",p:602},{n:107,ar:"الماعون",ur:"الماعون",p:602},{n:108,ar:"الكوثر",ur:"الکوثر",p:602},{n:109,ar:"الكافرون",ur:"الکافرون",p:603},{n:110,ar:"النصر",ur:"النصر",p:603},{n:111,ar:"المسد",ur:"اللہب",p:603},{n:112,ar:"الإخلاص",ur:"الاخلاص",p:604},{n:113,ar:"الفلق",ur:"الفلق",p:604},{n:114,ar:"الناس",ur:"الناس",p:604}];

  const PDF_PATH='./assets/quran.pdf',LAST_PAGE_KEY='quranLastPage',FAV_KEY='quranFavoritesV1',THEME_KEY='quranReadingTheme';
  let pdfDoc=null,currentZoom=1,readingTheme=localStorage.getItem(THEME_KEY)||'night',activeTab='surah',loadedThrough=0,loadingBatch=false,pageObserver=null,bottomObserver=null,userScrollArmed=false,lastTouchY=null;
  const readerEl=id=>document.getElementById(id);
  function savedPage(){return Math.max(1,Number(localStorage.getItem(LAST_PAGE_KEY)||localStorage.getItem(PAGE_KEY))||1);}
  function saveCurrentPage(n){page=Math.max(1,Math.min(Number(n)||1,pdfDoc?pdfDoc.numPages:9999));localStorage.setItem(PAGE_KEY,String(page));localStorage.setItem(LAST_PAGE_KEY,String(page));$('quranPageLabel').textContent='صفحہ '+page+(pdfDoc?' / '+pdfDoc.numPages:'');updateGoalUI();}
  function getFavs(){try{return JSON.parse(localStorage.getItem(FAV_KEY)||'[]');}catch(e){return [];}}
  function toggleFav(n){const f=getFavs(),i=f.indexOf(n);if(i>=0)f.splice(i,1);else f.push(n);localStorage.setItem(FAV_KEY,JSON.stringify(f));renderList();}
  function applyTheme(){const w=$('quranScrollWrap');if(!w)return;const styles={night:['#081A13','#fff'],sepia:['#f1e6cc','#352b1e'],day:['#fff','#222']};const c=styles[readingTheme]||styles.night;w.style.background=c[0];w.style.color=c[1];$('quranReaderView').style.background=c[0];$('quranThemeBtn').textContent=readingTheme==='night'?'Night':readingTheme==='sepia'?'Sepia':'Day';localStorage.setItem(THEME_KEY,readingTheme);}
  function cardButton(label,detail,action,star){const b=document.createElement('button');b.type='button';b.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:12px;border:1px solid rgba(231,201,111,.35);border-radius:10px;background:#1D4332;color:#fff;text-align:right;font-weight:700;';const t=document.createElement('span');t.textContent=label+(detail?' — '+detail:'');const s=document.createElement('span');s.textContent=star?'★':'›';s.style.color='#E7C96F';b.append(t,s);b.addEventListener('click',action);return b;}
  function normalizeQuranSearch(value){
    return String(value||'').normalize('NFKC').toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,'')
      .replace(/\u0640/g,'')
      .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
      .replace(/ک/g,'ك').replace(/ی/g,'ي')
      .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  }
  function renderList(){
    const list=$('quranListView');
    if(!list)return;
    const q=normalizeQuranSearch($('quranSearch')&&$('quranSearch').value);
    list.replaceChildren();
    let rows=[];
    if(activeTab==='surah'){
      rows=SURAH_LIST.filter(x=>!q||normalizeQuranSearch([x.ur,x.ar,x.n].join(' ')).includes(q))
        .map(x=>({label:x.n+'. '+x.ur+' ('+x.ar+')',detail:'صفحہ '+(x.p+QURAN_OFFSET),run:()=>openPage(x.p+QURAN_OFFSET),star:x.n}));
    }else if(activeTab==='para'){
      rows=PARA_PAGES.map((p,i)=>({label:'پارہ '+(i+1),detail:'صفحہ '+(p+QURAN_OFFSET),run:()=>openPage(p+QURAN_OFFSET),search:'para '+(i+1)+' juz '+(i+1)+' '+(p+QURAN_OFFSET)}))
        .filter(x=>!q||normalizeQuranSearch(x.label+' '+x.detail+' '+x.search).includes(q));
    }else{
      rows=SURAH_LIST.filter(x=>getFavs().includes(x.n))
        .filter(x=>!q||normalizeQuranSearch([x.ur,x.ar,x.n].join(' ')).includes(q))
        .map(x=>({label:x.n+'. '+x.ur+' ('+x.ar+')',detail:'صفحہ '+(x.p+QURAN_OFFSET),run:()=>openPage(x.p+QURAN_OFFSET),star:x.n}));
    }
    list.dataset.renderedCount=String(rows.length);
    if(!rows.length){
      const empty=document.createElement('p');
      empty.textContent=q?'کوئی نتیجہ نہیں ملا۔':'ابھی کوئی سورت پسندیدہ میں محفوظ نہیں۔';
      empty.style.cssText='margin:18px 8px;text-align:center;color:#E7C96F;font-weight:700;';
      list.append(empty);
      return;
    }
    rows.forEach(x=>{
      const row=document.createElement('div');
      row.style.cssText='display:flex;align-items:stretch;gap:6px;width:100%;flex:0 0 auto;';
      const b=cardButton(x.label,x.detail,x.run,false);
      b.style.flex='1 1 auto';
      b.style.minWidth='0';
      b.style.minHeight='48px';
      row.append(b);
      if(x.star){
        const fav=document.createElement('button');
        fav.type='button';
        fav.setAttribute('aria-label',getFavs().includes(x.star)?'پسندیدہ سے ہٹائیں':'پسندیدہ میں شامل کریں');
        fav.textContent=getFavs().includes(x.star)?'★':'☆';
        fav.style.cssText='flex:0 0 46px;min-width:46px;border:1px solid rgba(231,201,111,.45);border-radius:10px;background:#1D4332;color:#E7C96F;font-size:22px;';
        fav.addEventListener('click',()=>toggleFav(x.star));
        row.append(fav);
      }
      list.append(row);
    });
  }
  async function ensurePdf(){if(pdfDoc)return pdfDoc;if(!window.pdfjsLib)throw new Error('PDF.js دستیاب نہیں');pdfjsLib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.js';const task=pdfjsLib.getDocument({url:PDF_PATH,disableAutoFetch:false,disableStream:false});pdfDoc=await task.promise;return pdfDoc;}
  function renderPage(n){
    return pdfDoc.getPage(n).then(async pg=>{
      const wrap=$('quranScrollWrap');
      const base=pg.getViewport({scale:1});
      const availableWidth=Math.max(240,(wrap.clientWidth||window.innerWidth)-16);
      const availableHeight=Math.max(320,(wrap.clientHeight||window.innerHeight)-16);
      // Fit the complete PDF page inside the visible reader area, not merely its width.
      // This prevents half of the following page appearing on initial open.
      const fit=Math.min(availableWidth/base.width,availableHeight/base.height);
      const scale=fit*currentZoom;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const vp=pg.getViewport({scale:scale*dpr});
      const cssWidth=Math.round(base.width*scale);
      const cssHeight=Math.round(base.height*scale);
      const canvas=document.createElement('canvas');
      canvas.dataset.page=String(n);
      canvas.style.cssText='display:block;max-width:none;height:auto;flex:0 0 auto;background:white;box-shadow:0 2px 12px #0005;border-radius:2px;';
      canvas.width=Math.floor(vp.width);
      canvas.height=Math.floor(vp.height);
      canvas.style.width=cssWidth+'px';
      canvas.style.setProperty('--quran-render-width',cssWidth+'px');
      canvas.style.height=cssHeight+'px';
      canvas.setAttribute('aria-label','قرآن صفحہ '+n);
      await pg.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;
      const holder=document.createElement('div');
      holder.dataset.page=String(n);
      holder.style.cssText='width:100%;min-width:100%;min-height:100%;display:flex;align-items:center;justify-content:center;flex:0 0 auto;';
      holder.append(canvas);
      return holder;
    });
  }
  async function loadMorePages(){if(loadingBatch||!pdfDoc||loadedThrough>=pdfDoc.numPages)return;loadingBatch=true;const wrap=$('quranScrollWrap'),sentinel=$('quranLoadMore');if(sentinel)sentinel.remove();const next=loadedThrough+1;try{const node=await renderPage(next);wrap.append(node);loadedThrough=next;observePageNodes();}catch(e){console.error('Quran page render failed',e);const err=document.createElement('p');err.textContent='صفحہ لوڈ نہیں ہو سکا: '+e.message;wrap.append(err);}finally{const s=document.createElement('div');s.id='quranLoadMore';s.style.cssText='height:2px;flex:0 0 2px;';wrap.append(s);loadingBatch=false;}}
  function observePageNodes(){if(pageObserver)pageObserver.disconnect();const wrap=$('quranScrollWrap');pageObserver=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio);if(visible.length){const n=Number(visible[0].target.dataset.page);if(n)saveCurrentPage(n);}}, {root:wrap,threshold:[.25,.5,.75]});wrap.querySelectorAll('[data-page]').forEach(el=>pageObserver.observe(el));}
  async function openPage(startPage){await ensurePdf();const pane=$('view-quran');const alreadyOpen=!!(pane&&pane.classList.contains('quran-reader-open'));if(!alreadyOpen){try{history.pushState({myWazaifView:'quran',quranReader:true},'', '#quran-reader');}catch(e){}window.__myWazaifQuranReaderOpen=true;}if(pane)pane.classList.add('quran-reader-open');document.body.classList.add('quran-reading');$('quranHeader').style.display='none';$('quranListView').style.display='none';$('quranReaderView').style.display='block';const wrap=$('quranScrollWrap');wrap.innerHTML='';userScrollArmed=false;lastTouchY=null;const first=Math.max(1,Math.min(Number(startPage)||savedPage(),pdfDoc.numPages));loadedThrough=first-1;saveCurrentPage(first);if(bottomObserver)bottomObserver.disconnect();await loadMorePages();applyTheme();wrap.scrollTop=0;}
  function backToList(){if(pageObserver)pageObserver.disconnect();if(bottomObserver)bottomObserver.disconnect();$('quranReaderView').style.display='none';$('quranHeader').style.display='block';$('quranListView').style.display='flex';const pane=$('view-quran');if(pane)pane.classList.remove('quran-reader-open');document.body.classList.remove('quran-reading');window.__myWazaifQuranReaderOpen=false;renderList();}
  window.__myWazaifQuranHandleBack=function(){if(!window.__myWazaifQuranReaderOpen)return false;backToList();return true;};
  window.__myWazaifQuranIsReading=function(){return !!window.__myWazaifQuranReaderOpen;};
  function syncReadingMode(){const pane=$('view-quran');document.body.classList.toggle('quran-reading',!!pane&&pane.classList.contains('quran-reader-open'));}
  function initQuranUI(){document.querySelectorAll('#quranTabs [data-qtab]').forEach(btn=>btn.addEventListener('click',()=>{activeTab=btn.dataset.qtab;document.querySelectorAll('#quranTabs [data-qtab]').forEach(x=>{const on=x===btn;x.style.background=on?'#E7C96F':'rgba(29,67,50,.85)';x.style.color=on?'#081A13':'#fff';});renderList();}));$('quranSearch').addEventListener('input',renderList);$('quranResumeBtn').addEventListener('click',()=>openPage(savedPage()).catch(e=>alert(e.message)));$('quranBackToList').addEventListener('click',()=>{if(window.__myWazaifQuranReaderOpen&&history.state&&history.state.quranReader)history.back();else backToList();});$('quranZoomIn').addEventListener('click',async()=>{currentZoom=Math.min(2.5,Math.round((currentZoom+.25)*100)/100);const p=savedPage();await openPage(p);});$('quranZoomOut').addEventListener('click',async()=>{currentZoom=Math.max(.65,Math.round((currentZoom-.25)*100)/100);const p=savedPage();await openPage(p);});$('quranThemeBtn').addEventListener('click',()=>{readingTheme=readingTheme==='night'?'sepia':readingTheme==='sepia'?'day':'night';applyTheme();});const wrap=$('quranScrollWrap');wrap.addEventListener('scroll',()=>{const items=[...wrap.querySelectorAll('[data-page]')];if(items.length){const mid=wrap.getBoundingClientRect().top+wrap.clientHeight*.35;let best=items[0],dist=Infinity;items.forEach(el=>{const r=el.getBoundingClientRect(),d=Math.abs((r.top+r.bottom)/2-mid);if(d<dist){dist=d;best=el;}});saveCurrentPage(Number(best.dataset.page));}if(userScrollArmed&&wrap.scrollTop+wrap.clientHeight>=wrap.scrollHeight-120)loadMorePages();},{passive:true});wrap.addEventListener('wheel',e=>{if(e.deltaY>0){userScrollArmed=true;if(wrap.scrollTop+wrap.clientHeight>=wrap.scrollHeight-120)loadMorePages();}},{passive:true});wrap.addEventListener('touchstart',e=>{lastTouchY=e.touches&&e.touches.length?e.touches[0].clientY:null;},{passive:true});wrap.addEventListener('touchmove',e=>{const y=e.touches&&e.touches.length?e.touches[0].clientY:null;if(y!==null&&lastTouchY!==null&&y<lastTouchY-3){userScrollArmed=true;if(wrap.scrollTop+wrap.clientHeight>=wrap.scrollHeight-120)loadMorePages();}lastTouchY=y;},{passive:true});renderList();applyTheme();}
  document.addEventListener('DOMContentLoaded',async()=>{if(!$('quranScrollWrap')||!window.pdfjsLib)return;bindGoalControls();initQuranUI();syncReadingMode();const pane=$('view-quran');if(pane)new MutationObserver(syncReadingMode).observe(pane,{attributes:true,attributeFilter:['class']});try{await ensurePdf();const last=savedPage();$('quranPageLabel').textContent='صفحہ '+last+' / '+pdfDoc.numPages;}catch(error){console.error('Bundled Quran load failed',error);$('quranListView').textContent='قرآن فائل APK میں دستیاب نہیں۔ نئی APK انسٹال کریں۔';}});
})();