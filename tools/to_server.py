# One-time conversion of the browser demo (single HTML) into the server-connected app.
import sys,re
src,dst=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf-8').read()
def R(a,b,cnt=1):
    global s
    assert a in s,a[:90]; s=s.replace(a,b,cnt)
def cut(start,end_incl):
    global s
    i=s.index(start);j=s.index(end_incl,i)+len(end_incl);s=s[:i]+s[j:]
# --- storage layer
i=s.index("let ST=null;try{ST=JSON.parse(localStorage.getItem(KEY2))}catch(e){}");j=s.index("const save=()=>{try{localStorage.setItem(KEY2,JSON.stringify(ST))}catch(e){}};")
j=j+len("const save=()=>{try{localStorage.setItem(KEY2,JSON.stringify(ST))}catch(e){}};")
s=s[:i]+r"""let ST={concerns:[],users:[],perms:null,mother:'Mohammadia Digital'};
let D=fixD(blankConcern('', '', ''));
const concernOf=id=>ST.concerns.find(c=>c.id==id);
/* ---------- server sync ---------- */
const BASE_COLLS=['companies','categories','colors','godowns','designations','heads','banks','products','employees','customers','suppliers','imeis','purchases','sales','collections','expenses'];
const RCOLLS=[...new Set([...BASE_COLLS,...LISTS])];
let TOKEN=null;try{TOKEN=localStorage.getItem('ims_token')}catch(e){}
const SNAP={};let LAST={};let SAVING=false,DIRTY=false,ONLINE=true;
const rkey=x=>String(x.id!=null?x.id:x.imei);
async function API(path,body,method){const r=await fetch('/api'+path,{method:method||(body?'POST':'GET'),headers:{'content-type':'application/json',...(TOKEN?{authorization:'Bearer '+TOKEN}:{})},body:body?JSON.stringify(body):undefined});
 let j={};try{j=await r.json()}catch(e){}if(r.status==401&&path!='/login'){forceLogout('আবার লগইন করুন');throw new Error('auth')}if(!r.ok){const e=new Error(j.error||('Error '+r.status));e.status=r.status;e.j=j;throw e}return j}
function netState(ok,msg){ONLINE=ok;const b=document.getElementById('net');if(b){b.style.display=ok?'none':'block';b.textContent=msg||'সার্ভারের সাথে সংযোগ নেই — পরিবর্তনগুলো এখনো সেভ হয়নি, আবার চেষ্টা হচ্ছে…'}}
function buildData(cid,res){const d={};RCOLLS.forEach(k=>d[k]=[]);const snap={rec:{},kv:{}};RCOLLS.forEach(k=>snap.rec[k]={});
 res.records.forEach(r=>{(d[r.coll]=d[r.coll]||[]).push(r.data);(snap.rec[r.coll]=snap.rec[r.coll]||{})[r.rid]={s:JSON.stringify(r.data),u:r.updated}});
 Object.keys(d).forEach(k=>{if(d[k].length&&d[k][0].id!=null)d[k].sort((a,b)=>(+a.id||0)-(+b.id||0))});
 res.kv.forEach(r=>{d[r.k]=r.data;snap.kv[r.k]=JSON.stringify(r.data)});SNAP[cid]=snap;LAST[cid]=res.ts;return fixD(d)}
async function loadConcernData(cid){const res=await API('/data?cid='+cid);const c=concernOf(cid);c.data=buildData(cid,res);if(!c.data.company||!c.data.company.name)c.data.company={name:c.name,address:'',mobile:''};return c.data}
function diffOf(cid,d){const snap=SNAP[cid]||(SNAP[cid]={rec:{},kv:{}});const up=[],del=[],kv={};
 RCOLLS.forEach(k=>{const rows=d[k]||[],seen=new Set(),sm=snap.rec[k]||(snap.rec[k]={});rows.forEach(x=>{if(!x||typeof x!='object')return;const id=rkey(x);seen.add(id);const st=JSON.stringify(x),p=sm[id];if(!p||p.s!==st)up.push({coll:k,rid:id,data:x,base:p?p.u:0,s:st})});
  Object.keys(sm).forEach(id=>{if(!seen.has(id))del.push({coll:k,rid:id,base:sm[id].u})})});
 Object.keys(d).forEach(k=>{if(RCOLLS.includes(k))return;const st=JSON.stringify(d[k]);if(snap.kv[k]!==st)kv[k]=d[k]});return{up,del,kv}}
async function syncConcern(cid,force){const c=concernOf(cid);if(!c||!c.data)return;const {up,del,kv}=diffOf(cid,c.data);if(!up.length&&!del.length&&!Object.keys(kv).length)return;
 const res=await API('/sync',{cid,up:up.map(({s,...r})=>r),del,kv,force:!!force});const snap=SNAP[cid];
 up.forEach(r=>(snap.rec[r.coll]=snap.rec[r.coll]||{})[r.rid]={s:r.s,u:res.ts});del.forEach(r=>delete snap.rec[r.coll][r.rid]);Object.keys(kv).forEach(k=>snap.kv[k]=JSON.stringify(kv[k]))}
async function saveNow(){if(!me||!me.cid)return;if(SAVING){DIRTY=true;return}SAVING=true;
 try{do{DIRTY=false;await syncConcern(me.cid)}while(DIRTY);netState(true)}
 catch(e){if(e.status==409){toast('অন্য কেউ একই সময়ে এই তথ্য বদলেছে — সর্বশেষ তথ্য আনা হলো, কাজটা আবার করুন');await loadConcernData(me.cid).catch(()=>{});D=concernOf(me.cid).data;rerender()}
  else if(e.status==403){toast(e.message);await loadConcernData(me.cid).catch(()=>{});D=concernOf(me.cid).data;rerender()}
  else if(e.message!='auth'){netState(false);setTimeout(saveNow,8000)}}
 finally{SAVING=false}}
const save=()=>{saveNow()};
async function pollChanges(){if(!me||!me.cid||SAVING)return;const c=concernOf(me.cid);if(!c||!c.data)return;const {up,del,kv}=diffOf(me.cid,c.data);if(up.length||del.length||Object.keys(kv).length){saveNow();return}
 try{const res=await API('/changes?cid='+me.cid+'&since='+(LAST[me.cid]||0));netState(true);if(!res.records.length&&!res.deleted.length&&!res.kv.length){LAST[me.cid]=res.ts;return}
  const snap=SNAP[me.cid],d=c.data;res.records.forEach(r=>{const arr=d[r.coll]=d[r.coll]||[];const i=arr.findIndex(x=>rkey(x)==r.rid);if(i>=0)arr[i]=r.data;else arr.push(r.data);(snap.rec[r.coll]=snap.rec[r.coll]||{})[r.rid]={s:JSON.stringify(r.data),u:r.updated}});
  res.deleted.forEach(r=>{if(d[r.coll])d[r.coll]=d[r.coll].filter(x=>rkey(x)!=r.rid);if(snap.rec[r.coll])delete snap.rec[r.coll][r.rid]});
  res.kv.forEach(r=>{d[r.k]=r.data;snap.kv[r.k]=JSON.stringify(r.data)});LAST[me.cid]=res.ts;
  const busy=draft||document.querySelector('#dlg.on')||(document.activeElement&&['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName));if(!busy)rerender()}catch(e){if(e.message!='auth')netState(false)}}
setInterval(pollChanges,15000);
async function setConcernAsync(id){const c=concernOf(id)||ST.concerns[0];if(!c)return;if(!c.data)await loadConcernData(c.id);D=c.data;me.cid=c.id;const b=document.querySelector('nav.side .brand');if(b)b.innerHTML=esc(D.company.name);draft=null;editId=null}
function setConcern(id){const c=concernOf(id);if(c&&c.data){D=c.data;me.cid=c.id;const b=document.querySelector('nav.side .brand');if(b)b.innerHTML=esc(D.company.name);draft=null;editId=null}else setConcernAsync(id).then(()=>{renderTop();rerender()})}
async function boot(){const j=await API('/boot');me={u:j.me.u,role:j.me.role,uid:j.me.id,cid:0,name:j.me.name};ST.users=j.users||[];ST.mother=j.mother||'Mohammadia Digital';ST.concerns=j.concerns.map(c=>({id:c.id,name:c.name,data:null}));
 if(!ST.concerns.length){forceLogout('এই আইডির কোনো Concern নেই');return}
 ST.perms=j.perms||defPerms();if(me.role==SUPER)await Promise.all(ST.concerns.map(c=>loadConcernData(c.id)));
 await setConcernAsync(me.role==SUPER?ST.concerns[0].id:j.me.cid);$('#login').style.display='none';$('#setup').style.display='none';$('#app').classList.add('on');$('#un').textContent=me.u;$('#rl').textContent=me.role;renderTop();if(!location.hash||location.hash=='#')location.hash='dashboard';go()}
function forceLogout(msg){me=null;TOKEN=null;try{localStorage.removeItem('ims_token')}catch(e){}$('#dlg').classList.remove('on');$('#app').classList.remove('on');$('#login').style.display='';$('#p').value='';if(msg)$('#le').textContent=msg}
"""+s[j:]
R("if(!ST.perms)ST.perms=defPerms();","")
# --- login handler
i=s.index(" if(fm.id=='lf'){");j=s.index("return}\n",s.index("\n",i)+1)+len("return}\n")
s=s[:i]+r""" if(fm.id=='lf'){const btn=fm.querySelector('button');btn.disabled=true;$('#le').textContent='';API('/login',{u:$('#u').value.trim(),p:$('#p').value}).then(j=>{TOKEN=j.token;try{localStorage.setItem('ims_token',TOKEN)}catch(e){}return boot()}).catch(e=>{$('#le').textContent=e.message}).finally(()=>btn.disabled=false);return}
 if(fm.id=='sf'){const btn=fm.querySelector('button');if(f.p!=f.p2){$('#se').textContent='Password দুবার মেলেনি';return}btn.disabled=true;API('/setup',{mother:f.mother,concern:f.concern,u:f.u,p:f.p,name:f.name}).then(async j=>{TOKEN=j.token;try{localStorage.setItem('ims_token',TOKEN)}catch(e){}
  const d=fixD(blankConcern(f.concern,f.address,f.mobile));d.opening.cash=+f.cash||0;ST.concerns=[{id:j.cid,name:f.concern,data:d}];SNAP[j.cid]={rec:{},kv:{}};await syncConcern(j.cid);await boot()}).catch(e=>{$('#se').textContent=e.message}).finally(()=>btn.disabled=false);return}
"""+s[j:]
# --- super admin handlers
i=s.index(" if(a=='concern'){");j=s.index(" if(a=='dedit'){",i)
s=s[:i]+r""" if(a=='concern'){(async()=>{if(editId){const c=concernOf(editId);Object.assign(c.data.company,{name:f.name,address:f.address,mobile:f.mobile});c.name=f.name;await API('/concerns',{id:c.id,name:f.name});await syncConcern(c.id);editId=null}
  else{const r=await API('/concerns',{name:f.name});const d=fixD(blankConcern(f.name,f.address,f.mobile));d.opening.cash=+f.cash||0;ST.concerns.push({id:r.id,name:f.name,data:d});SNAP[r.id]={rec:{},kv:{}};await syncConcern(r.id)}
  renderTop();rerender();toast('Concern সেভ হয়েছে')})().catch(e=>toast(e.message));return}
 if(a=='user'){API('/users',{id:editId||0,u:f.u,name:f.name,role:f.role,cid:+f.cid,active:!!f.active,p:f.p||''}).then(j=>{ST.users=j.users;editId=null;rerender();toast('User সেভ হয়েছে')}).catch(e=>toast(e.message));return}
 if(a=='perms'){const fd=new FormData(fm);ROLES.forEach(r=>ST.perms[r]=ITEMS.filter(i=>fd.has(r+'|'+i[0])).map(i=>i[0]));API('/settings',{perms:ST.perms}).then(()=>{rerender();toast('Permission সেভ হয়েছে')}).catch(e=>toast(e.message));return}
 if(a=='mypass'){if(f.n!=f.c){toast('নতুন পাসওয়ার্ড দুবার মেলেনি');return}API('/password',{old:f.o,new:f.n}).then(()=>{fm.reset();toast('Password বদলানো হয়েছে')}).catch(e=>toast(e.message));return}
 if(a=='restore'){let j;try{j=JSON.parse(f.j)}catch(e){toast('ব্যাকআপটা সঠিক নয়');return}if(!fm.dataset.sure){fm.dataset.sure=1;toast('নিশ্চিত হলে আবার Restore চাপুন');return}API('/restore',j).then(()=>{toast('Restore হয়েছে, আবার লগইন করুন');setTimeout(()=>forceLogout(''),1200)}).catch(e=>toast(e.message));return}
"""+s[j:]
R(" else if(d.delc){if(ST.concerns.length<2){toast('শেষ Concern মোছা যায় না');return}if(b.dataset.sure){ST.concerns=ST.concerns.filter(c=>c.id!=d.delc);ST.users=ST.users.filter(u=>u.cid!=d.delc);if(me.cid==d.delc)setConcern(ST.concerns[0].id);renderTop();done('Concern আর তার আইডিগুলো মুছে ফেলা হয়েছে')}",
  " else if(d.delc){if(ST.concerns.length<2){toast('শেষ Concern মোছা যায় না');return}if(b.dataset.sure){API('/concerns/delete',{id:+d.delc}).then(()=>{ST.concerns=ST.concerns.filter(c=>c.id!=d.delc);ST.users=ST.users.filter(u=>u.cid!=d.delc);if(me.cid==d.delc)setConcern(ST.concerns[0].id);renderTop();rerender();toast('Concern আর তার আইডিগুলো মুছে ফেলা হয়েছে')}).catch(e=>toast(e.message))}")
R(" else if(d.delu){if(b.dataset.sure){ST.users=ST.users.filter(u=>u.id!=d.delu);done('User মুছে ফেলা হয়েছে')}",
  " else if(d.delu){if(b.dataset.sure){API('/users/delete',{id:+d.delu}).then(j=>{ST.users=j.users;rerender();toast('User মুছে ফেলা হয়েছে')}).catch(e=>toast(e.message))}")
R(" else if('permreset' in d){ST.perms=defPerms();done('মূল সাইটের মতো Permission ফিরিয়ে আনা হয়েছে')}",
  " else if('permreset' in d){ST.perms=defPerms();API('/settings',{perms:ST.perms}).then(()=>{rerender();toast('মূল সাইটের মতো Permission ফিরিয়ে আনা হয়েছে')}).catch(e=>toast(e.message))}")
R("else if(d.open){setConcern(+d.open);renderTop();location.hash='dashboard';toast('Concern খোলা হয়েছে')}","else if(d.open){setConcernAsync(+d.open).then(()=>{renderTop();location.hash='dashboard';rerender();toast('Concern খোলা হয়েছে')})}")
R("if(t.id=='cpick'){setConcern(+t.value);location.hash='dashboard';rerender();toast('Concern বদলানো হয়েছে');return}","if(t.id=='cpick'){setConcernAsync(+t.value).then(()=>{location.hash='dashboard';rerender();toast('Concern বদলানো হয়েছে')});return}")
# backup view
i=s.index("'sa-backup'(){");j=s.index("\n",i)
j2=s.index("\nmypass(){",i)
s=s[:i]+r"""'sa-backup'(){if(!window.__bk){API('/backup').then(j=>{window.__bk=JSON.stringify(j);rerender()}).catch(e=>toast(e.message));return '<div class="pane"><h3>Backup &amp; Restore</h3><p class="note">ব্যাকআপ তৈরি হচ্ছে…</p></div>'}const bk=window.__bk;window.__bk=null;return `<div class="pane"><h3>Backup &amp; Restore</h3><p class="note">সব Concern, ইউজার (পাসওয়ার্ড এনক্রিপ্ট করা) আর হিসাবের পুরো ব্যাকআপ — ${Math.round(bk.length/1024)} KB। "Copy" চেপে কপি করে নিরাপদ জায়গায় (যেমন নিজের ইমেইলে) রেখে দিন। নিয়মিত, অন্তত সপ্তাহে একবার নিন।</p>
 <textarea id="bk" rows="6" readonly>${esc(bk)}</textarea><div style="margin-top:8px"><button class="btn" data-copybk>Copy backup</button></div></div>
 <div class="pane"><h3>Restore</h3><form data-a="restore"><textarea name="j" rows="6" placeholder="ব্যাকআপ এখানে পেস্ট করুন" required></textarea><p class="note" style="color:var(--bad)">Restore করলে সার্ভারের বর্তমান সব ডেটা ব্যাকআপের ডেটা দিয়ে বদলে যাবে, আর সবাইকে আবার লগইন করতে হবে।</p><button class="btn rd">Restore</button></form></div>`},
'sa-audit'(){if(!window.__au){API('/audit').then(j=>{window.__au=j.rows;rerender()}).catch(e=>toast(e.message));return '<div class="pane"><p class="note">লোড হচ্ছে…</p></div>'}const R=window.__au;window.__au=null;return `<div class="pane"><h3>Activity Log (সর্বশেষ ৩০০)</h3>${table([['সময়',r=>new Date(r.ts).toLocaleString('en-GB')],['User',r=>esc(r.u)],['Concern',r=>r.cid?esc((concernOf(r.cid)||{name:r.cid}).name):''],['Action',r=>esc(r.action)],['Detail',r=>esc(r.detail)]],R)}</div>`},"""+s[j2:]
R("['sa-backup','Backup & Restore',SA]","['sa-backup','Backup & Restore',SA],['sa-audit','Activity Log',SA]")
# user form: Super admin password note + min length; remove demo-password phrasing
R("""<div><label>${ed?'New Password (ফাঁকা = আগেরটা)':'Password'}</label><input name="p" ${ed?'':'required'}></div>""","""<div><label>${ed?'New Password (ফাঁকা = আগেরটা)':'Password (কমপক্ষে ৬ অক্ষর)'}</label><input name="p" ${ed?'':'required'} minlength="6" autocomplete="new-password"></div>""")
R("""<input type="password" name="n" required minlength="4">""","""<input type="password" name="n" required minlength="6">""")
# summary: data is loaded for super at boot; guard null
R("'sa-summary'(){const sv=D;const rows=ST.concerns.map(c=>{","'sa-summary'(){const sv=D;const rows=ST.concerns.filter(c=>c.data).map(c=>{")
R("Data Manager — ${esc(D.company.name)}</h3><p class=\"note\" style=\"color:var(--bad)\">","Data Manager — ${esc(D.company.name)}</h3><p class=\"note\" style=\"color:var(--bad)\">প্রতিটা পরিবর্তন Activity Log-এ জমা থাকে। ")
# concerns table: guard
s=s.replace("['Products',c=>c.data.products.length,'n'],['Stock',c=>c.data.imeis.filter(inStock).length,'n']","['Products',c=>c.data?c.data.products.length:'','n'],['Stock',c=>c.data?c.data.imeis.filter(inStock).length:'','n']")
s=s.replace("['Concern',c=>esc(c.data.company.name)],['Address',c=>esc(c.data.company.address)]","['Concern',c=>esc(c.data?c.data.company.name:c.name)],['Address',c=>esc(c.data?c.data.company.address:'')]")
s=s.replace("u.cid?esc((concernOf(u.cid)||{data:{company:{name:'—'}}}).data.company.name):'সব Concern'","u.cid?esc((concernOf(u.cid)||{name:'—'}).name):'সব Concern'")
s=s.replace("""${ST.concerns.map(c=>`<option value="${c.id}"${c.id==me.cid?' selected':''}>${esc(c.data.company.name)}</option>`).join('')}""","""${ST.concerns.map(c=>`<option value="${c.id}"${c.id==me.cid?' selected':''}>${esc(c.data?c.data.company.name:c.name)}</option>`).join('')}""")
s=s.replace("""${ST.concerns.map(c=>`<option value="${c.id}"${ed&&ed.cid==c.id?' selected':''}>${esc(c.data.company.name)}</option>`).join('')}""","""${ST.concerns.map(c=>`<option value="${c.id}"${ed&&ed.cid==c.id?' selected':''}>${esc(c.data?c.data.company.name:c.name)}</option>`).join('')}""")
# logout
R("$('#lo').onclick=()=>{me=null;$('#dlg').classList.remove('on');$('#app').classList.remove('on');$('#login').style.display='';$('#p').value=''};",
  "$('#lo').onclick=()=>{const fin=()=>forceLogout('');if(!ONLINE){fin();return}saveNow().finally(()=>API('/logout',{}).catch(()=>{}).finally(fin))};\nwindow.addEventListener('beforeunload',e=>{if(me&&me.cid&&concernOf(me.cid)&&concernOf(me.cid).data){const x=diffOf(me.cid,D);if(x.up.length||x.del.length||Object.keys(x.kv).length){saveNow();e.preventDefault();e.returnValue=''}}});\n(async()=>{try{if(TOKEN){await boot();return}const st=await API('/status');if(st.setup){$('#login').style.display='none';$('#setup').style.display=''}}catch(e){if(e.message!='auth')$('#le').textContent='সার্ভারে পৌঁছানো যাচ্ছে না: '+e.message}})();")
# login page + setup page markup
R("""<p>Mohammadia Digital (samsung) — Welcome To IMS</p>""","""<p>Mohammadia Digital — Welcome To IMS</p>""")
i=s.index('<div class="hint">ডেমো লগইন');j=s.index('</div>',i)+6;s=s[:i]+s[j:]
R("""<style>
#app{display:none;min-height:100vh}""","""<section id="setup" style="display:none;min-height:100vh;place-items:center;padding:24px 16px;background:linear-gradient(160deg,var(--nv) 0 45%,var(--bg) 45%)">
  <div class="lg" style="margin:40px auto">
    <h1>প্রথমবার সেটআপ</h1>
    <p>সফটওয়্যার এই প্রথম চালু হচ্ছে। মূল প্রতিষ্ঠান, প্রথম Concern আর আপনার Super Admin আইডি তৈরি করুন। এটা একবারই দেখাবে।</p>
    <form id="sf">
      <div><label>মূল প্রতিষ্ঠানের নাম</label><input name="mother" value="Mohammadia Digital" required></div>
      <div><label>প্রথম Concern-এর নাম</label><input name="concern" value="Mohammadia Digital (samsung)" required></div>
      <div><label>ঠিকানা</label><input name="address" value="Gazi Market , Radhanagor , Satkhira."></div>
      <div><label>মোবাইল</label><input name="mobile" value="01731171678 ,01976237606"></div>
      <div><label>শুরুর ক্যাশ (Opening Cash)</label><input name="cash" type="number" value="0"></div>
      <div><label>আপনার নাম</label><input name="name" value="Owner"></div>
      <div><label>Super Admin User Name</label><input name="u" required autocomplete="username"></div>
      <div><label>Password (কমপক্ষে ৬ অক্ষর)</label><input name="p" type="password" minlength="6" required autocomplete="new-password"></div>
      <div><label>Password আবার</label><input name="p2" type="password" minlength="6" required autocomplete="new-password"></div>
      <div class="err" id="se"></div>
      <button class="btn" style="width:100%">তৈরি করুন</button>
    </form>
  </div>
</section>
<div id="net" style="display:none;position:fixed;top:0;left:0;right:0;z-index:30;background:#d1342f;color:#fff;text-align:center;padding:6px;font-size:14px"></div>

<style>
#setup .lg form>div{margin-bottom:12px}
#app{display:none;min-height:100vh}""")
R("<span>Mohammadia Digital IMS — demo</span>","<span>Mohammadia Digital IMS</span>")
R("<title>Mohammadia Digital IMS</title>","<title>Mohammadia Digital IMS</title>")
# remove claude:search meta (not needed on own site) and jsbarcode stays
s=re.sub(r'<meta name="claude:search"[^>]*>\n','',s)
# remove seed sample-only data generators from running: seed() and seedX() functions remain but unused
open(dst,'w',encoding='utf-8').write(s)
print('converted')
