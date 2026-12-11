/* TypingMind Activity Manager v1.0.1 | MIT | No network requests or API keys. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.TypingMindActivityManager?.destroy?.();
    root.TypingMindActivityManager = api;
    api.start(root);
  }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  const VERSION = '1.0.1';
  const PREFIX = 'tm-activity-manager:v1:';
  const STATUSES = Object.freeze({
    action: { label: 'Action required', color: '#ef4444' },
    progress: { label: 'In progress', color: '#eab308' },
    review: { label: 'Ready for review', color: '#3b82f6' },
    external: { label: 'Awaiting external response', color: '#a855f7' },
    completed: { label: 'Completed', color: '#22c55e' },
    hold: { label: 'On hold', color: '#94a3b8' },
    unknown: { label: 'Unclassified', color: 'transparent' }
  });
  const DEFAULTS = Object.freeze({ enabled: true, recents: true, dashboard: true, indicators: true,
    automation: true, unread: true, autoRead: true, pins: true, notifyResponse: false,
    notifyAction: false, markers: true, recentLimit: 12, collapsed: false, dashboardCollapsed: false,
    includeArchived: false, recentsCollapsed: false });
  const PROMPT = 'At the end of a final response, optionally add exactly one standalone status line: ' +
    '[TMAM:ACTION_REQUIRED], [TMAM:READY_FOR_REVIEW], [TMAM:AWAITING_EXTERNAL], [TMAM:COMPLETED], or [TMAM:ON_HOLD]. ' +
    'Use ACTION_REQUIRED only when you need my input, information, approval or intervention. ' +
    'Use AWAITING_EXTERNAL only when a specific third party or external dependency is blocking the next step. ' +
    'Use COMPLETED only when the entire requested task is successfully finished, nothing needs my review or approval, and no action remains. ' +
    'Use ON_HOLD only when I have explicitly paused the project. Otherwise use READY_FOR_REVIEW. ' +
    'Never claim background work continues after a response. Do not put markers in examples or quotations.';

  function time(value) {
    if (value == null || value === '') return 0;
    const n = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  function textOf(content) {
    if (typeof content === 'string') return content;
    if (!Array.isArray(content)) return '';
    return content.filter(x => x && (x.type === 'text' || x.type === 'output_text')).map(x => typeof x.text === 'string' ? x.text : '').join('\n');
  }
  function fingerprint(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36) + ':' + s.length;
  }
  function normalize(key, value) {
    if (typeof key !== 'string' || !key.startsWith('CHAT_') || !value || typeof value !== 'object' || !Array.isArray(value.messages)) return null;
    if (value.deletedAt) return null;
    const id = key.slice(5);
    if (!id || (value.id && value.id !== id) || (value.chatID && value.chatID !== id)) return null;
    const messages = value.messages.filter(m => m && typeof m === 'object');
    const assistant = messages.findLast(m => m.role === 'assistant' && (textOf(m.content).trim() || m.otherOutputs?.length));
    const last = messages.findLast(m => m.role === 'user' || m.role === 'assistant' || m.role === 'tool');
    const content = assistant ? textOf(assistant.content) : '';
    const latestTime = messages.reduce((n, m) => Math.max(n, time(m.updatedAt), time(m.createdAt)), 0);
    const assistantID = assistant ? String(assistant.uuid || assistant.id || time(assistant.createdAt) || messages.indexOf(assistant)) : '';
    const response = assistant ? assistantID + ':' + fingerprint(content + JSON.stringify(assistant.otherOutputs || [])) : '';
    const lastText = textOf(last?.content);
    return { id, title: String(value.chatTitle || value.title || 'Untitled chat').slice(0, 240),
      updated: Math.max(time(value.updatedAt), latestTime, time(value.createdAt)), archived: !!value.archivedAt,
      response, assistantID, assistantTime: time(assistant?.createdAt),
      assistantText: content.slice(-6000), lastRole: last?.role || '',
      lastText: lastText.slice(-2000), lastToken: last ? String(last.uuid || last.id || '') + ':' + fingerprint(lastText) : '',
      count: messages.length };
  }
  function classify(text, markers = true) {
    const clean = String(text || '').replace(/```[\s\S]*?```/g, '').replace(/^\s*>.*$/gm, '').trim();
    const marker = clean.match(/(?:^|\n)\s*\[TMAM:(ACTION_REQUIRED|READY_FOR_REVIEW|AWAITING_EXTERNAL|COMPLETED|ON_HOLD)\]\s*$/);
    if (markers && marker) {
      return { status: { ACTION_REQUIRED:'action', READY_FOR_REVIEW:'review', AWAITING_EXTERNAL:'external', COMPLETED:'completed', ON_HOLD:'hold' }[marker[1]], reason: 'Explicit assistant status marker (not independently verified)' };
    }
    const tail = clean.slice(-1800).replace(/\*\*/g, '');
    if (/(?:^|[.!?]\s+|\n)(?:before I (?:can )?(?:continue|proceed)[,:]?\s*)?(?:please (?:confirm|approve|provide|send|upload|choose|select)|(?:can|could|would) you (?:please )?(?:confirm|approve|provide|send|upload|choose|select)|I (?:need|require) (?:your|you to)|I(?:'m| am) (?:waiting for|awaiting) your (?:approval|confirmation|input))/i.test(tail)) {
      return { status:'action', reason:'Local text rule: explicit request for your input; check the response' };
    }
    if (/(?:^|[.!?]\s+|\n)(?:we(?:'re| are)|I(?:'m| am)|the (?:task|project) is) (?:now )?(?:waiting for|awaiting) (?:a |the |our )?(?:customer|client|supplier|third[- ]party|external|vendor|courier)\b/i.test(tail)) {
      return { status:'external', reason:'Local text rule: explicit external dependency; check the response' };
    }
    return { status:'review', reason:'Saved assistant response available; task completion is not implied' };
  }
  function explicitPause(text) {
    return /^(?:please\s+)?(?:pause (?:this|the) (?:project|task|work)|put (?:this|the) (?:project|task|work) on hold|hold (?:this|the) (?:project|task))[.!\s]*$/i.test(String(text || '').trim());
  }
  function initialRecord(chat) {
    return { status:'unknown', auto:true, unread:false, pin:false, observed:chat.response, read:chat.response,
      lastToken:chat.lastToken, updated:0, reason:'Existing conversation; no status assumed', notified:'' };
  }
  function advance(previous, chat, options = {}) {
    const { now = Date.now(), active = false, settled = true, automation = true, unread = true, markers = true } = options;
    const r = { ...(previous || initialRecord(chat)) };
    if (!previous) return { record:r, responseEvent:false };
    const changed = chat.response && chat.response !== r.observed;
    let responseEvent = false;
    if (changed && settled && !active) {
      r.observed = chat.response;
      if (unread) r.unread = chat.response !== r.read;
      if (automation && r.auto && chat.lastRole === 'assistant') Object.assign(r, classify(chat.assistantText, markers));
      responseEvent = true;
    }
    if (automation && r.auto) {
      if (active) { r.status = 'progress'; r.reason = 'Generation activity observed in the open application'; }
      else if (chat.lastRole === 'user' && chat.lastToken !== r.lastToken) {
        if (explicitPause(chat.lastText)) { r.status='hold'; r.reason='Explicit pause instruction'; }
        else { r.status='action'; r.reason='Instruction saved; active generation has not been detected'; }
      } else if (r.status === 'progress' && !active) {
        if (chat.lastRole === 'assistant' && settled) Object.assign(r, classify(chat.assistantText, markers));
        else { r.status='action'; r.reason='Generation is no longer observable; check whether it finished or stopped'; }
      }
    }
    r.lastToken = chat.lastToken;
    if (JSON.stringify(r) !== JSON.stringify(previous)) r.updated = now;
    return { record:r, responseEvent };
  }
  function selectChats(chats, records, filter = 'all', includeArchived = false) {
    return chats.filter(c => (includeArchived || !c.archived) && (filter === 'all' ||
      filter === 'unread' && records[c.id]?.unread || filter === 'pinned' && records[c.id]?.pin ||
      records[c.id]?.status === filter)).sort((a,b) => b.updated - a.updated || a.id.localeCompare(b.id));
  }
  function validSettings(value) {
    const out = { ...DEFAULTS };
    if (!value || typeof value !== 'object') return out;
    for (const k of Object.keys(out)) if (typeof out[k] === 'boolean' && typeof value[k] === 'boolean') out[k] = value[k];
    out.recentLimit = Math.min(100, Math.max(3, Math.round(Number(value.recentLimit) || DEFAULTS.recentLimit)));
    return out;
  }
  function validRecord(v) {
    if (!v || typeof v !== 'object') return null;
    const r = { status: Object.hasOwn(STATUSES,v.status) ? v.status : 'unknown', auto:v.auto !== false,
      unread:!!v.unread, pin:!!v.pin, updated:time(v.updated) };
    for (const k of ['observed','read','lastToken','notified','reason']) r[k] = typeof v[k] === 'string' ? v[k].slice(0,500) : '';
    return r;
  }

  let runtime;
  async function openReadOnly(w) {
    if (!w.indexedDB) throw Error('IndexedDB is unavailable');
    if (typeof w.indexedDB.databases === 'function') {
      const databases = await w.indexedDB.databases();
      if (!databases.some(d => d.name === 'keyval-store')) throw Error('TypingMind chat database was not found');
    }
    return new Promise((resolve,reject) => {
      const req = w.indexedDB.open('keyval-store');
      req.onupgradeneeded = () => { req.transaction.abort(); reject(Error('Chat database missing; creation was blocked')); };
      req.onerror = () => reject(Error('Could not open the chat database read-only'));
      req.onblocked = () => reject(Error('Chat database is temporarily busy'));
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('keyval')) { db.close(); reject(Error('Unsupported chat storage schema')); return; }
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }
  async function readChats(w, id) {
    const db = await openReadOnly(w);
    return new Promise((resolve,reject) => {
      const out = [];
      let tx;
      try {
        tx = db.transaction('keyval','readonly');
        const store = tx.objectStore('keyval');
        const req = id ? store.get('CHAT_' + id) : store.openCursor(w.IDBKeyRange.bound('CHAT_', 'CHAT_\uffff'));
        req.onsuccess = () => {
          if (id) { const c = normalize('CHAT_' + id,req.result); if (c) out.push(c); }
          else { const cursor=req.result; if (cursor) { const c=normalize(cursor.key,cursor.value); if(c)out.push(c); cursor.continue(); } }
        };
        req.onerror = () => { /* transaction error handles rejection */ };
        tx.oncomplete = () => { db.close(); resolve(out); };
        tx.onerror = tx.onabort = () => { db.close(); reject(Error('Chat data could not be read')); };
      } catch (_) { db.close(); reject(Error('Unsupported chat storage schema')); }
    });
  }
  function start(w) {
    const d = w.document;
    if (!d?.body) { const startLater=()=>start(w); d?.addEventListener('DOMContentLoaded',startLater,{once:true}); return; }
    const abort = new w.AbortController();
    const signal=abort.signal;
    const records=Object.create(null), chats=new Map(), pending=new Map();
    let settings, rootEl, shadow, panel, list, counts, note, settingsDialog, detailDialog, timer;
    let stopped=false, inflight=null, scanAt=0, current='', currentSince=0, domSignature='', changedAt=0;
    let filter='all', shown=100, error='', renderKey='', readCandidate='', readSince=0, unreadSuppressed='';
    let notificationAt=0, lastScan=0, activeIDs=new Map();
    const parse = key => { try { return JSON.parse(w.localStorage.getItem(key)); } catch (_) { return null; } };
    settings=validSettings(parse(PREFIX+'settings'));
    const persistSettings=()=>{ try { w.localStorage.setItem(PREFIX+'settings',JSON.stringify(settings)); } catch (_) { error='Settings could not be saved; local storage may be full or blocked'; } };
    function getRecord(c) { return records[c.id] || (records[c.id]=validRecord(parse(PREFIX+'chat:'+c.id)) || initialRecord(c)); }
    function save(id,r) {
      records[id]=r;
      try { w.localStorage.setItem(PREFIX+'chat:'+id,JSON.stringify(r)); }
      catch (_) { error='Status could not be saved; local storage may be full or blocked'; }
    }
    function modify(id,fn) { const c=chats.get(id); if(!c)return; const r={...getRecord(c)}; fn(r); r.updated=Date.now();save(id,r);render(true);decorate(); }
    function el(tag, text, cls) { const n=d.createElement(tag); if(text!=null)n.textContent=text; if(cls)n.className=cls;return n; }
    function button(text,fn,label) { const n=el('button',text);n.type='button';if(label)n.setAttribute('aria-label',label);n.addEventListener('click',fn);return n; }
    function dot(status) {const n=el('span',null,'dot');n.style.background=STATUSES[status]?.color || 'transparent';if(status==='unknown')n.style.border='1px solid currentColor';n.setAttribute('aria-hidden','true');return n;}
    const visible=n=>!!(n && n.getClientRects().length && w.getComputedStyle(n).visibility!=='hidden');
    function chatID() { try { return new URLSearchParams(w.location.hash.slice(1)).get('chat') || ''; } catch (_) { return ''; } }
    function openChat(id) { w.location.hash='chat='+encodeURIComponent(id); }
    function activity(now) {
      const id=chatID();
      if(id!==current) {current=id;currentSince=now;domSignature='';changedAt=0;unreadSuppressed='';readCandidate='';}
      const nodes=Array.from(d.querySelectorAll('[data-element-id="ai-response"]'));
      const node=nodes.at(-1);
      const sig=node ? (node.getAttribute('data-message-uuid') || '')+':'+fingerprint(node.textContent || '') : '';
      if(now-currentSince > 2000 && domSignature && sig && sig!==domSignature && id) changedAt=now;
      domSignature=sig;
      // Guarded DOM capability detection. No request interception, private React state, or API calls.
      const stop=Array.from(d.querySelectorAll('button[data-element-id],button[aria-label]')).find(n=>
        /^(stop-generating-button|stop-generation-button|stop-response-button)$/.test(n.getAttribute('data-element-id') || '') ||
        /^(stop generating|stop generation|stop response)$/i.test(n.getAttribute('aria-label') || ''));
      const active=!!id && (visible(stop) || (changedAt > 0 && now-changedAt<8000));
      if(active) activeIDs.set(id,now);
      // Observation expires: never keep a background chat yellow indefinitely after navigation.
      for(const [key,at] of activeIDs) if(now-at>10000)activeIDs.delete(key);
      if(!active && id)activeIDs.delete(id);
      return {id,node,active};
    }
    function notify(c,r) {
      if(!('Notification' in w) || w.Notification.permission!=='granted')return;
      if(!(settings.notifyResponse || (settings.notifyAction && r.status==='action')))return;
      if(r.notified===c.response || Date.now()-notificationAt<15000)return;
      if(d.visibilityState==='visible' && d.hasFocus() && current===c.id)return;
      const send=()=>{
        const latest=validRecord(parse(PREFIX+'chat:'+c.id)) || r;
        if(latest.notified===c.response)return;
        const notification=new w.Notification('TypingMind Activity Manager',{
          body:r.status==='action'?'A conversation needs your input.':'A new response is ready to review.',
          tag:'tmam-'+c.id, silent:true });
        notification.onclick=()=>{w.focus();openChat(c.id);notification.close();};
        save(c.id,{...latest,notified:c.response});notificationAt=Date.now();
      };
      if(w.navigator.locks)w.navigator.locks.request('tmam-notifications',send).catch(()=>{});
      else send();
    }
    function refresh(force=false) {
      if(stopped || !settings.enabled)return Promise.resolve();
      if(inflight)return force ? inflight.then(()=>refresh(true)) : inflight;
      inflight=scan(force).finally(()=>{inflight=null;});
      return inflight;
    }
    async function scan(force) {
      try {
        const now=Date.now(), a=activity(now);
        const full=force || now-scanAt>(d.visibilityState==='hidden'?30000:15000);
        const rows=full || a.id ? await readChats(w,full?null:a.id) : [];
        if(stopped)return;
        if(full) {const ids=new Set(rows.map(c=>c.id));for(const id of chats.keys())if(!ids.has(id)){chats.delete(id);pending.delete(id);}scanAt=now;lastScan=now;}
        for(const c of rows) {
          const known=chats.has(c.id), old=chats.get(c.id);
          chats.set(c.id,c);
          const stored=records[c.id] || validRecord(parse(PREFIX+'chat:'+c.id));
          const prev=stored || initialRecord(c);
          if(c.response!==prev.observed) {
            if(pending.get(c.id)?.response!==c.response)pending.set(c.id,{response:c.response,at:now});
          } else pending.delete(c.id);
          const settled=!pending.has(c.id) || now-pending.get(c.id).at>=8000;
          // First installation baselines existing responses without false unread floods.
          const result=advance(stored || (known?prev:null),c,{now,active:activeIDs.has(c.id),settled,
            automation:settings.automation, unread:settings.unread, markers:settings.markers});
          if(!stored || JSON.stringify(result.record)!==JSON.stringify(stored))save(c.id,result.record);
          else records[c.id]=result.record;
          if(result.responseEvent)notify(c,result.record);
          if(old?.lastToken!==c.lastToken)renderKey='';
        }
        error=''; render();decorate();markVisibleRead(a,now);
      } catch(e) {error=e.message || 'Chat storage unavailable';render(true);}
    }
    function markVisibleRead(a,now) {
      if(!settings.unread || !settings.autoRead || !settings.enabled || a.active || unreadSuppressed===a.id ||
        d.visibilityState!=='visible' || !d.hasFocus() || !a.node || now-currentSince<2500) {readCandidate='';return;}
      const c=chats.get(a.id), r=c&&getRecord(c);
      if(!c || !r.unread || r.observed!==c.response || a.node.getAttribute('data-message-uuid')!==c.assistantID)return;
      const rect=a.node.getBoundingClientRect();
      // The end of the newest response must be visible, so opening a long chat does not mark it read.
      if(rect.bottom<0 || rect.bottom>w.innerHeight || rect.right<0 || rect.left>w.innerWidth){readCandidate='';return;}
      if(readCandidate!==c.response){readCandidate=c.response;readSince=now;return;}
      if(now-readSince>=2000)modify(c.id,v=>{v.unread=false;v.read=c.response;});
    }
    function decorate() {
      for(const n of d.querySelectorAll('[data-tmam-indicator]')) {
        if(!settings.enabled || !settings.indicators || !chats.has(n.getAttribute('data-tmam-indicator')))n.remove();
      }
      if(!settings.enabled || !settings.indicators)return;
      for(const n of d.querySelectorAll('[data-element-id="sidebar-chat-item"][data-element-key]')) {
        const id=n.getAttribute('data-element-key'),c=chats.get(id);if(!c)continue;
        const r=getRecord(c);let b=n.querySelector('[data-tmam-indicator]');
        if(!b) {
          b=button('',e=>{e.preventDefault();e.stopPropagation();details(id);});
          b.setAttribute('data-tmam-indicator',id);
          b.style.cssText='position:absolute;inset-inline-start:1px;top:12px;width:10px;height:10px;border-radius:50%;z-index:2;padding:0;cursor:pointer;box-sizing:border-box;';
          n.appendChild(b);
        }
        b.style.background=STATUSES[r.status]?.color || 'transparent';
        b.style.border=r.status==='unknown'?'1px solid #94a3b8':'0';
        b.style.boxShadow=settings.unread&&r.unread?'0 0 0 2px Canvas,0 0 0 3px #3b82f6':'none';
        b.title=STATUSES[r.status].label+(r.auto?'':' (manual)')+(settings.unread&&r.unread?' · Unread':'');
        b.setAttribute('aria-label','Activity status: '+c.title+' — '+b.title);
      }
    }
    function mount() {
      if(stopped)return;
      const anchor=d.querySelector('[data-element-id="sidebar-beginning-part"]');
      if(!rootEl) {
        rootEl=el('section');rootEl.id='tm-activity-manager';rootEl.setAttribute('aria-label','TypingMind Activity Manager');
        shadow=rootEl.attachShadow({mode:'open'});
        const style=el('style'); style.textContent=CSS;shadow.appendChild(style);
        panel=el('div',null,'panel');shadow.appendChild(panel);
      }
      // Other application sections have no chat sidebar. Keep our UI detached
      // there, including top-layer dialogs, rather than covering native controls.
      if(!anchor) {
        shadow.querySelectorAll('dialog[open]').forEach(modal=>modal.close());
        rootEl.remove();
        return;
      }
      if(rootEl.parentNode!==anchor)anchor.appendChild(rootEl);
      rootEl.style.cssText='display:block;width:100%;';
      const ink=w.getComputedStyle(anchor).color.match(/\d+/g);
      rootEl.style.colorScheme=ink && (Number(ink[0])+Number(ink[1])+Number(ink[2]))/3>150?'dark':'light';
    }
    function ago(ms) {if(!ms)return 'Time unknown';const n=Math.max(0,Date.now()-ms);if(n<60000)return 'Just now';if(n<3600000)return Math.floor(n/60000)+'m ago';if(n<86400000)return Math.floor(n/3600000)+'h ago';return Math.floor(n/86400000)+'d ago';}
    function row(c) {
      const r=getRecord(c), wrap=el('div',null,'row');
      const state=button('',()=>details(c.id),'Status for '+c.title);state.className='state';state.appendChild(dot(r.status));state.title=STATUSES[r.status].label+' · '+r.reason;
      const link=el('a',null,'chat');link.href='#chat='+encodeURIComponent(c.id);link.title=c.title;
      link.appendChild(el('span',c.title,'title'));
      const meta=el('span',null,'meta');const t=el('time',ago(c.updated));if(c.updated){t.dateTime=new Date(c.updated).toISOString();t.title=new Date(c.updated).toLocaleString();}meta.appendChild(t);
      if(settings.unread&&r.unread){meta.appendChild(el('b',' · Unread','unread'));link.classList.add('unread-title');}
      if(!r.auto)meta.appendChild(el('span',' · Manual'));
      if(c.archived)meta.appendChild(el('span',' · Archived'));
      link.appendChild(meta);wrap.append(state,link);
      const menu=button('⋯',()=>details(c.id),'Manage '+c.title);menu.className='more';wrap.appendChild(menu);return wrap;
    }
    function setFilter(value){filter=value;shown=100;settings.collapsed=false;persistSettings();render(true);}
    function render(force=false) {
      mount();if(!rootEl)return;
      const all=selectChats([...chats.values()],records,'all',settings.includeArchived);
      const key=JSON.stringify([settings,filter,shown,error,Math.floor(Date.now()/60000),all.map(c=>[c.id,c.title,c.updated,getRecord(c)])]);
      if(!force&&key===renderKey)return;renderKey=key;
      panel.replaceChildren();
      const header=el('div',null,'heading');
      const toggle=button((settings.collapsed?'▸':'▾')+' Activity',()=>{settings.collapsed=!settings.collapsed;persistSettings();render(true);});toggle.setAttribute('aria-expanded',String(!settings.collapsed));header.appendChild(toggle);
      header.appendChild(button('⚙',()=>preferences(),'Activity Manager settings'));panel.appendChild(header);
      if(!settings.enabled){panel.appendChild(button('Activity Manager disabled · Enable',()=>{settings.enabled=true;persistSettings();scanAt=0;refresh(true);}));return;}
      if(settings.collapsed)return;
      if(error)panel.appendChild(el('p',error,'notice'));
      if(settings.dashboard){
        const title=button((settings.dashboardCollapsed?'▸':'▾')+' Dashboard',()=>{settings.dashboardCollapsed=!settings.dashboardCollapsed;persistSettings();render(true);});title.className='subheading';title.setAttribute('aria-expanded',String(!settings.dashboardCollapsed));panel.appendChild(title);
        if(!settings.dashboardCollapsed){counts=el('div',null,'counts');
          for(const [s,info] of Object.entries(STATUSES)){
            const count=all.filter(c=>getRecord(c).status===s).length;if(s==='unknown'&&!count)continue;
            const b=button('',()=>setFilter(filter===s?'all':s));b.append(dot(s),el('span',info.label),el('b',String(count)));b.setAttribute('aria-pressed',String(filter===s));counts.appendChild(b);
          }
          if(settings.unread){const b=button('Unread responses · '+all.filter(c=>getRecord(c).unread).length,()=>setFilter(filter==='unread'?'all':'unread'));b.setAttribute('aria-pressed',String(filter==='unread'));counts.appendChild(b);}
          panel.appendChild(counts);
        }
      }
      const toolbar=el('div',null,'toolbar');toolbar.appendChild(button('All chats',()=>setFilter('all')));toolbar.appendChild(button('Refresh',()=>refresh(true)));panel.appendChild(toolbar);
      if(settings.pins&&filter==='all') {const pins=all.filter(c=>getRecord(c).pin);if(pins.length){const pin=el('details');pin.open=true;pin.appendChild(el('summary','Pinned · '+pins.length));const pinned=el('div',null,'list pins');pins.forEach(c=>pinned.appendChild(row(c)));pin.appendChild(pinned);panel.appendChild(pin);}}
      if(settings.recents||filter!=='all') {
        const rows=selectChats([...chats.values()],records,filter,settings.includeArchived);
        const recents=el('details');recents.open=!settings.recentsCollapsed;recents.addEventListener('toggle',()=>{if(!recents.isConnected)return;settings.recentsCollapsed=!recents.open;persistSettings();});recents.appendChild(el('summary',filter==='all'?'Recents · Across all folders':(STATUSES[filter]?.label || (filter==='unread'?'Unread responses':'Pinned'))+' · '+rows.length));
        list=el('div',null,'list');const limit=filter==='all'?settings.recentLimit:shown;
        rows.slice(0,limit).forEach(c=>list.appendChild(row(c)));if(!rows.length)list.appendChild(el('p',lastScan?'No matching conversations.':'Reading local conversations…','notice'));
        recents.appendChild(list);if(filter!=='all'&&rows.length>shown)recents.appendChild(button('Show more',()=>{shown+=100;render(true);}));panel.appendChild(recents);
      }
      note=el('p','Local only · '+all.length+' chats','footnote');note.title='v'+VERSION+' · Latest full scan: '+(lastScan?new Date(lastScan).toLocaleTimeString():'pending')+' · Unclassified chats have no assumed status.';panel.appendChild(note);
    }
    function dialog(title) {
      const modal=el('dialog',null,'modal');const head=el('div',null,'heading');head.append(el('h2',title),button('Close',()=>modal.close()));modal.appendChild(head);
      modal.addEventListener('close',()=>modal.remove(),{once:true});modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
      shadow.appendChild(modal);modal.showModal();return modal;
    }
    function details(id) {
      detailDialog?.close();const c=chats.get(id);if(!c)return;const r=getRecord(c);detailDialog=dialog(c.title);
      detailDialog.appendChild(el('p',STATUSES[r.status].label+' · '+(r.auto?'Automatic':'Manual override')));
      detailDialog.appendChild(el('p',r.reason,'notice'));
      const options=el('div',null,'status-options');
      for(const [s,info] of Object.entries(STATUSES))if(s!=='unknown'){
        const b=button('',()=>{modify(id,v=>{v.status=s;v.auto=false;v.reason='Manually selected; automatic classification paused for this chat';});detailDialog.close();});b.append(dot(s),el('span',info.label));options.appendChild(b);
      }
      detailDialog.appendChild(options);
      detailDialog.appendChild(button('Re-enable automatic classification',()=>{modify(id,v=>{v.auto=true;Object.assign(v,c.lastRole==='assistant'?classify(c.assistantText,settings.markers):{status:'unknown',reason:'Automatic classification enabled; awaiting observable activity'});});detailDialog.close();}));
      if(settings.unread)detailDialog.appendChild(button(r.unread?'Mark as read':'Mark as unread',()=>{modify(id,v=>{v.unread=!r.unread;v.read=v.unread?'':c.response;});if(!r.unread)unreadSuppressed=id;detailDialog.close();}));
      if(settings.pins)detailDialog.appendChild(button(r.pin?'Unpin priority conversation':'Pin priority conversation',()=>{modify(id,v=>v.pin=!v.pin);detailDialog.close();}));
      detailDialog.appendChild(button('Open original conversation',()=>{openChat(id);detailDialog.close();}));
    }
    function download(filename,value) {
      const url=w.URL.createObjectURL(new w.Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=filename;a.click();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);
    }
    function preferences() {
      settingsDialog?.close();settingsDialog=dialog('Activity Manager settings');
      settingsDialog.appendChild(el('p','v'+VERSION+' · All classification runs locally. No extra model calls.','notice'));
      const labels={enabled:'Enable Activity Manager',recents:'Show global Recents',dashboard:'Show activity dashboard',indicators:'Show status dots in folders',automation:'Automatic status classification',unread:'Track unread responses',autoRead:'Mark read when the newest response end is visible',pins:'Enable priority pins',markers:'Read explicit TMAM status markers',includeArchived:'Include archived chats',notifyResponse:'Notify when a new response is available',notifyAction:'Notify when your input is required'};
      for(const [k,label] of Object.entries(labels)) {
        const wrap=el('label',null,'setting');const input=el('input');input.type='checkbox';input.checked=settings[k];
        input.addEventListener('change',async()=>{
          if(input.checked&&k.startsWith('notify')) {
            if(!('Notification' in w)){input.checked=false;settingsDialog.appendChild(el('p','Desktop notifications are unavailable in this browser.','notice'));return;}
            const permission=await w.Notification.requestPermission();if(permission!=='granted'){input.checked=false;return;}
          }
          settings[k]=input.checked;persistSettings();renderKey='';render(true);decorate();if(k==='enabled'&&settings.enabled)refresh(true);
        });wrap.append(input,el('span',label));settingsDialog.appendChild(wrap);
      }
      const label=el('label','Number of recent conversations','setting');const limit=el('input');limit.type='number';limit.min='3';limit.max='100';limit.value=String(settings.recentLimit);limit.addEventListener('change',()=>{settings=validSettings({...settings,recentLimit:limit.value});limit.value=String(settings.recentLimit);persistSettings();render(true);});label.appendChild(limit);settingsDialog.appendChild(label);
      const guide=el('details');guide.appendChild(el('summary','Optional model instructions'));
      guide.appendChild(el('p','Add these instructions to your chosen global or agent system prompt for explicit statuses. Existing messages and prompts are never edited automatically. Markers are model claims, not proof of task completion.'));
      const prompt=el('textarea');prompt.readOnly=true;prompt.value=PROMPT;prompt.setAttribute('aria-label','Optional status instructions');guide.appendChild(prompt);settingsDialog.appendChild(guide);
      settingsDialog.appendChild(button('Export Activity Manager settings and statuses',()=>download('typingmind-activity-manager-settings.json',{version:1,settings,records})));
      const importLabel=el('label','Restore Activity Manager settings','setting');const file=el('input');file.type='file';file.accept='application/json,.json';
      file.addEventListener('change',async()=>{try{
        const f=file.files?.[0];if(!f)return;if(f.size>5000000)throw Error('Backup is too large');const data=JSON.parse(await f.text());
        if(data.version!==1||!data.records||typeof data.records!=='object')throw Error('Not an Activity Manager backup');
        settings=validSettings(data.settings);persistSettings();for(const [id,value]of Object.entries(data.records)){const r=validRecord(value);if(r&&chats.has(id))save(id,r);}settingsDialog.close();render(true);decorate();
      }catch(e){settingsDialog.appendChild(el('p','Restore failed: '+e.message,'notice'));}});importLabel.appendChild(file);settingsDialog.appendChild(importLabel);
      settingsDialog.appendChild(el('p','To uninstall: disable the extension in TypingMind Settings → Extensions, remove its URL, then reload. Safe mode: https://www.typingmind.com/?safe_mode=1. Extension records can be retained for reinstall.','notice'));
      settingsDialog.appendChild(button('Disable now',()=>{settings.enabled=false;persistSettings();settingsDialog.close();render(true);decorate();}));
    }
    w.addEventListener('storage',e=>{if(e.key===PREFIX+'settings'){settings=validSettings(parse(e.key));render(true);decorate();}else if(e.key?.startsWith(PREFIX+'chat:')){const id=e.key.slice((PREFIX+'chat:').length),r=validRecord(parse(e.key));if(r)records[id]=r;render(true);decorate();}},{signal});
    w.addEventListener('hashchange',()=>{readCandidate='';renderKey='';mount();refresh();},{signal});
    d.addEventListener('visibilitychange',()=>{readCandidate='';if(d.visibilityState==='visible')refresh(true);},{signal});
    const tick=()=>{if(stopped)return;mount();if(settings.enabled){refresh();decorate();}timer=w.setTimeout(tick,d.visibilityState==='hidden'?5000:1500);};
    runtime={destroy(){stopped=true;abort.abort();w.clearTimeout(timer);rootEl?.remove();d.querySelectorAll('[data-tmam-indicator]').forEach(n=>n.remove());},
      refresh:()=>refresh(true), version:VERSION};
    render(true);tick();
    return runtime;
  }
  const CSS=`
    :host{font:12px/1.4 system-ui,-apple-system,sans-serif;color:inherit;color-scheme:inherit}*{box-sizing:border-box}
    .panel{margin:6px 6px 2px;padding:8px;border:1px solid #94a3b83b;border-radius:12px;background:color-mix(in srgb,Canvas 94%,transparent);color:CanvasText;max-height:58vh;overflow:auto}
    button,a,input,summary{font:inherit}button{color:inherit;background:transparent;border:1px solid transparent;border-radius:6px;padding:5px 7px;text-align:left;cursor:pointer}
    button:hover,a:hover{background:color-mix(in srgb,CanvasText 8%,transparent)}button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid #3b82f6;outline-offset:1px}
    button[aria-pressed=true]{background:#3b82f61a;border-color:#3b82f6}.heading{display:flex;align-items:center;justify-content:space-between;gap:6px}.heading>button:first-child{font-weight:700;font-size:13px}
    .subheading{font-size:11px;font-weight:600;margin-top:4px}.counts{display:grid;grid-template-columns:1fr 1fr;gap:2px}.counts button{display:flex;align-items:center;gap:5px;font-size:11px;padding:4px}.counts button span:not(.dot){flex:1}.counts b{font-variant-numeric:tabular-nums}
    .dot{display:inline-block;width:8px;height:8px;border-radius:50%;flex:none}.toolbar{display:flex;justify-content:space-between;margin:5px 0;font-size:10px;opacity:.8}
    summary{cursor:pointer;font-weight:600;padding:4px}.list{max-height:280px;overflow:auto;overscroll-behavior:contain}.pins{max-height:140px}.row{display:flex;align-items:center;gap:3px;min-height:42px;border-radius:6px}.row:hover{background:#94a3b815}.state{padding:8px 4px}.chat{display:flex;flex:1;flex-direction:column;min-width:0;color:inherit;text-decoration:none;padding:3px;border-radius:4px}.title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}.meta{font-size:9px;opacity:.7}.more{font-size:17px;padding:3px}.unread{color:#3b82f6}.unread-title .title{font-weight:700}.footnote{font-size:9px;opacity:.6;margin:6px 0 0}.notice{font-size:11px;opacity:.8;overflow-wrap:anywhere}
    .modal{color:CanvasText;background:Canvas;width:440px;max-width:calc(100vw - 24px);max-height:85vh;overflow:auto;padding:18px;border:1px solid #94a3b84d;border-radius:14px;box-shadow:0 18px 80px #0005}.modal::backdrop{background:#0006}.modal h2{font-size:16px;margin:0;overflow-wrap:anywhere}.modal>button{display:block;margin:6px 0;border-color:#94a3b84d;width:100%}.status-options{display:grid;grid-template-columns:1fr 1fr;gap:4px}.status-options button{display:flex;align-items:center;gap:8px;border-color:#94a3b83b}.setting{display:flex;align-items:center;gap:8px;margin:10px 0}.setting input[type=number]{width:65px;margin-left:auto}.setting input[type=file]{width:180px}.modal textarea{width:100%;height:170px;padding:8px;font-size:11px}.modal details{margin:14px 0}.modal input{accent-color:#3b82f6}
  `;
  return { version:VERSION, start, destroy:()=>runtime?.destroy(), refresh:()=>runtime?.refresh(),
    STATUSES, DEFAULTS, PREFIX, PROMPT, time, textOf, fingerprint, normalize, classify, explicitPause,
    initialRecord, advance, selectChats, validSettings, validRecord, readChats };
});
