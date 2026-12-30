(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const staticPage = document.documentElement.dataset.static === 'true';
  const share = $('share');
  if (share) {
    share.hidden = staticPage || !['localhost','127.0.0.1'].includes(window.location?.hostname);
    if (staticPage) share.removeAttribute('href');
  }
  const money = n => Number.isFinite(n) ? n.toFixed(2) : '—';
  const pct = n => !Number.isFinite(n) ? '—' : (n > 0.00499 ? '+' : '') + (Math.abs(n)<.005 ? 0 : n).toFixed(2) + '%';
  const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stateText = {filled:'已成交',idle:'空仓',unfilled:'未成交',unknown:'未核验',pending:'待卖出',signal:'待核验'};
  const fmtDate = s => s ? '<span class="full-year">'+esc(s.slice(0,5))+'</span>'+esc(s.slice(5)) : '—';
  let data, days=365, filter='filled', page=0, visible=[], timer, busy=false;
  const size=10;
  // Decorative contour lines belong to the signal card only.
  $('waves').innerHTML=Array.from({length:39},(_,i)=>
    `<path d="M-12 ${100+i*2} C95 ${32+i*4},157 ${218-i*2},240 ${87+i*1.5} S345 ${2+i*3},393 ${50+i*2}" fill="none" stroke="${i%4?'#6ebcff':'#85eaff'}" stroke-width=".8" opacity="${.82-i*.016}"/>`).join('');
  const marks=$('marks');
  function showMarks(on) {
    marks.setAttribute('aria-pressed',String(on));
    $('curve').dataset.marks=$('guide').dataset.marks=String(on);
  }
  showMarks(false);
  marks.onclick=()=>showMarks($('curve').dataset.marks!=='true');

  function spark(values, color, id) {
    if(!values.length)return '';
    const lo=Math.min(...values), span=Math.max(...values)-lo;
    const points=values.map((v,i)=>[i*160/Math.max(1,values.length-1),span?29-26*(v-lo)/span:16]);
    const d=points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join('');
    return `<svg viewBox="0 0 160 36" preserveAspectRatio="none" aria-hidden="true" style="color:${color}">
      <defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".20"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      <path d="${d}V36H0Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function metrics(rows) {
    const gains=[0], rates=[], dips=[0], counts=[0];
    let balance=1, peak=1, dd=0, n=0, wins=0;
    for(const row of rows) {
      if(row.state!=='filled'||!Number.isFinite(row.net))continue;
      balance*=Math.max(0,1+row.net/100);
      peak=Math.max(peak,balance);
      dd=Math.min(dd,balance/peak-1);
      n++; if(row.net>0)wins++;
      gains.push(balance-1); rates.push(wins/n); dips.push(balance/peak-1); counts.push(wins);
    }
    return {gains,rates,dips,counts,n,wins,net:n ? (balance-1)*100 : null, loss:n ? dd*100 : null};
  }
  function opinionButton(code,name,day='') {
    return `<button type="button" class="opinion" data-opinion="${esc(code)}" data-name="${esc(name)}" data-day="${esc(day)}" aria-haspopup="dialog">首席观点</button>`;
  }
  let opinionRequest;
  async function opinions({opinion:code,name,day}) {
    const modal=$('chief'), list=$('chief-list'), info=$('chief-info');
    const then=$('chief-then'), now=$('chief-now');
    $('chief-title').textContent=name+' · '+code+'　首席观点';
    $('chief-period').hidden=true;
    list.textContent='正在查询观点…';
    info.textContent=staticPage?'公网仅显示摘要':'本机可展开全文';
    if(!modal.open)modal.showModal();
    opinionRequest?.abort();
    const request=opinionRequest=new AbortController();
    const timeout=setTimeout(()=>request.abort(),48000);
    try {
      const url=staticPage?'data/opinions/'+code+'.json?t='+Math.floor(Date.now()/60000):'/api/chief?code='+code;
      const res=await fetch(url,{cache:'no-store',signal:request.signal,headers:staticPage?{}:{'X-Dashboard':'1'}});
      if(request!==opinionRequest)return;
      if(!res.ok){
        list.textContent=staticPage?'该股票的摘要尚未同步。':(await res.json()).error;
        return;
      }
      const rows=await res.json();
      if(request!==opinionRequest)return;
      const summaryOnly=staticPage||Boolean(rows[0]?.summary);
      function display(historical) {
        const cutoff=day+' 14:50:00';
        const notes=rows.filter(r=>!historical||r.time<=cutoff).slice(0,3);
        then.setAttribute('aria-pressed',String(historical));
        now.setAttribute('aria-pressed',String(!historical));
        info.textContent=(historical?'截至 '+day+' 14:50':'最新发布')+' · 北京时间 · '+(staticPage?'摘要':summaryOnly?'全文暂不可用，显示缓存摘要':'全文')+' · 不参与选股';
        list.innerHTML=notes.map((r,i)=>`<details ${i?'':'open'}><summary><time>${esc(r.time)}</time><b>${esc(r.title)}</b></summary><p>${esc(summaryOnly?r.summary:r.body)}</p></details>`).join('');
        if(!notes.length)list.textContent=historical?'买入前暂无可用观点，可切换到最新观点。':'暂无相关观点。';
        list.scrollTop=0;
      }
      $('chief-period').hidden=!day;
      then.onclick=()=>display(true);
      now.onclick=()=>display(false);
      display(Boolean(day));
    } catch {
      if(request===opinionRequest)list.textContent='观点加载失败，请关闭后重试。';
    } finally { clearTimeout(timeout); }
  }
  $('chief-close').onclick=()=>$('chief').close();
  $('chief').onclose=()=>opinionRequest?.abort();
  let cutoffTimer;
  function signal() {
    clearTimeout(cutoffTimer);
    const l=data.latest;
    const beijing=new Date(Date.now()+8*3600000);
    const weekend=beijing.getUTCDay()%6===0;
    const today=beijing.toISOString().slice(0,10);
    const minute=beijing.getUTCHours()*60+beijing.getUTCMinutes();
    const trading=!weekend && ((minute>=570&&minute<690)||(minute>=780&&minute<890));
    const sampled=Date.parse((l.quote_at||l.price_at||'').replace(' ','T')+'+08:00');
    const oldDay=!weekend && minute>=570 && l.day<today && data.checked_at?.slice(0,10)<today;
    const expired=trading && l.preview && l.live && Date.now()-sampled>10*60000;
    if(oldDay || expired || (minute>=570 && !weekend && l.preview && l.live===false && minute<890)){
      $('previous').hidden=true;
      const delay=oldDay?'最新数据停在 '+esc(l.day):expired?'上次采样 '+esc(l.quote_at||l.price_at):
        data.as_of<data.target?'正在补齐 '+esc(data.target)+' 的行情':'尚未取得本次行情';
      $('signal').innerHTML=`<div><div class="sub">行情状态</div><div class="side"><h2>${oldDay||expired?'数据已过期':'数据未就绪'}</h2><span>${delay}，暂无有效选股结果</span></div></div>`;
      return;
    }
    const p=data.previous || (data.rows.at(-1)?.state==='filled' &&
      data.rows.at(-1).sell_day===l.day ? data.rows.at(-1) : null);
    const prior=$('previous');
    prior.hidden=!p;
    if(p){
      const settled=p.state==='filled', estimate=p.state==='estimate';
      prior.innerHTML=`<strong>${settled?'上一笔已结算':estimate?'上一笔预估':'上一笔持仓'}</strong>
        <b>${esc(p.name)} · ${esc(p.code)}</b><span>${esc(p.buy_day.slice(5))} 买入 ¥${money(p.buy)}</span>`+
        (settled||estimate ? `<span>${esc(p.sell_day.slice(5))} 14:50 ${estimate?'报价':'卖出'} ¥${money(p.sell)}</span>
         <b class="${tone(p.net)}">${estimate?'预估净收益':'净收益'} ${pct(p.net)}</b>${estimate?'<span>盘后核验，暂未计入统计</span>':''}`
         : p.state==='checking'?'<span>正在核验卖出行情</span>':'<span>下一交易日 14:50 模拟卖出</span>');
    }
    const cutoff=Date.parse(l.day+'T14:50:00+08:00');
    const remaining=cutoff-Date.now();
    if(l.preview && remaining>0){
      // Expire the card even when the network is down or Pages is still building.
      cutoffTimer=setTimeout(()=>{signal();load();},remaining);
    }
    if((l.preview && remaining<=0) ||
       (!l.live && !l.preview && l.state==='idle' && data.as_of<l.day && data.mode==='dashboard')){
      $('signal').innerHTML='<div><div class="sub">14:50 正式信号</div><div class="side"><h2>等待确认</h2><span>预选已结束，正式结果尚未同步</span></div></div>';
      return;
    }
    const waiting=l.state==='idle';
    const label=waiting?(p?.state==='pending'?'暂无新票':'空仓'):(l.name || stateText[l.state] || '等待更新');
    const detail=l.preview?(waiting?'当前无符合条件的股票，空仓观察':'14:50 确认'):waiting?'未达入选条件':l.name ? l.code+' · '+(l.state==='pending'?'已模拟买入，下一交易日 14:50 卖出':stateText[l.state]) : l.decision;
    const title=l.legacy_code?'增强版回放（旧版 '+esc(l.legacy_code)+' 不计入）':l.preview?(waiting?'盘中预选 · 当前空仓':'盘中预选 · 可能变化'):l.live?'14:50 正式信号 · 已锁定':l.day===data.checked_at?.slice(0,10)?'今日信号':'最近信号';
    const stamp=l.price_at || l.quote_at || [l.day,l.time].filter(Boolean).join(' ');
    $('signal').innerHTML=`
      <div><div class="sub">${weekend && !l.preview?'周末休市 · '+esc(l.day)+' 信号':p?.state==='pending'&&waiting?'盘中预选':title}</div>
        <div class="side"><h2>${l.code?`<button data-code="${esc(l.code)}" data-name="${esc(l.name)}">${esc(label)} ↗</button>`:esc(label)}</h2>
        <span>${esc(p?.state==='pending'&&waiting?'上一笔仍持有':detail)}</span></div>${l.code?opinionButton(l.code,l.name):''}</div>
      <div class="time">${staticPage && (l.price_at || l.quote_at) ? '采样 ' : ''}${esc(stamp || '等待更新')}<span>${l.price?(l.preview?'现价':l.state==='pending'?'模拟买入价':'信号价')+' ¥'+money(l.price):'北京时间'}</span></div>`;
  }
  function periodStart(end, length) {
    const date = new Date(end+'T00:00:00Z');
    if (length < 180) date.setUTCDate(date.getUTCDate()+1-length);
    else {
      const day=date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth()-(length===180?6:12));
      const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
      date.setUTCDate(Math.min(day,last)+1);
    }
    return date.toISOString().slice(0,10);
  }
  function render() {
    if(!data)return;
    const lower=periodStart(data.as_of,days);
    const start=lower<data.start?data.start:lower;
    visible=data.rows.filter(r=>r.buy_day>=start && r.sell_day<=data.as_of);
    const s=metrics(visible);
    const stat=(name,value,cls,mini,description)=>`<div class="metric" title="${description}"><span>${name}</span><strong class="${cls}">${value}</strong>${s.n?mini:''}</div>`;
    $('metrics').innerHTML=stat('累计净收益',pct(s.net),tone(s.net),spark(s.gains,'var(--'+(tone(s.net)||'accent')+')','net-mini'),'每笔结算后的累计净收益')+
      stat('胜率',s.n ? (100*s.wins/s.n).toFixed(1)+'%' : '—','',spark(s.rates,'var(--accent)','win-mini'),'每笔结算后的累计胜率')+
      stat('最大回撤',pct(s.loss),tone(s.loss),spark(s.dips,'var(--down)','dd-mini'),'每笔结算时相对前期高点的回撤')+
      stat('盈利 / 成交',s.wins+' / '+s.n,'',spark(s.counts,'var(--violet)','count-mini'),'累计盈利笔数变化');
    const from=data.start ? start : visible[0]?.buy_day;
    $('range').textContent=visible.length ? from+' 至 '+data.as_of : '该时段暂无数据';
    if(Number.isFinite(data.cost)) {
      $('cost').textContent=data.cost.toFixed(2);
      $('cost-yuan').textContent=String(Number((data.cost*100).toFixed(2)));
    }
    $('guide').hidden=!s.n;
    window.drawEquity($('curve'),visible);
    const options=[['filled','已成交'],['unfilled','未成交'],['unknown','未核验'],['pending','待卖出'],['idle','空仓'],['all','全部日期']];
    $('filter').innerHTML=options.map(([k,n])=>{
      const count=visible.filter(r=>k==='all'||r.state===k).length;
      return k==='pending'&&!count&&filter!==k?'':`<option value="${k}">${n} · ${count}</option>`;
    }).join('');
    $('filter').value=filter;
    renderLedger();
  }
  function record(r) {
    const filled=r.state==='filled' && Number.isFinite(r.net);
    const buyDate=fmtDate(r.buy_day);
    const sellDate=filled?fmtDate(r.sell_day):'—';
    const priceNote=r.code ? `<span class="mobile">买价 ${money(r.buy)}${filled?'　卖价 '+money(r.sell):''}</span>` : '';
    return `<details class="record"><summary class="cols">
      <span class="name">${filled?`<button class="chart-name" data-code="${esc(r.code)}" data-name="${esc(r.name)}" data-buy-day="${esc(r.buy_day)}" title="查看画线 K 线">${esc(r.name)} ↗</button>`:esc(r.name||stateText[r.state])}<small>${esc(r.code)}</small></span>
      <span>${buyDate}<small class="mobile">${filled?'卖 '+sellDate:''}</small></span>
      <span>${money(r.buy)}</span><span>${sellDate}</span><span>${money(r.sell)}</span>
      <span class="amount ${tone(r.net)}">${filled?pct(r.net):esc(stateText[r.state])}</span>
      <span class="opinion-cell">${filled?opinionButton(r.code,r.name,r.buy_day):''}</span><i class="chevron"></i>
      </summary><div class="explain">${priceNote}<span>${esc(r.decision)}</span>
      ${r.code?`<span>14:50 报价 ${money(r.reference)}　后五分钟开盘 ${money(r.first)}　最低 ${money(r.low)}</span>
        <button data-code="${esc(r.code)}" data-name="${esc(r.name)}" data-buy-day="${esc(r.buy_day)}">查看 K 线 ↗</button>`:''}
      </div></details>`;
  }
  function renderLedger() {
    const rows=visible.filter(r=>filter==='all'||r.state===filter).reverse();
    const pages=Math.ceil(rows.length/size);
    page=Math.max(0,Math.min(page,pages-1));
    const head=`<div class="cols head"><span>股票</span><span>信号日</span><span>模拟买价</span><span>卖出日</span><span>卖出价</span><span>净收益</span><span class="opinion-cell">研究</span><i></i></div>`;
    $('ledger').innerHTML=rows.length ? head+rows.slice(page*size,(page+1)*size).map(record).join('') :
      '<p class="empty">该时段没有符合条件的记录</p>';
    $('pager').innerHTML=pages>1?`<button data-step="-1" ${page?'':'disabled'}>上一页</button>${page+1} / ${pages}<button data-step="1" ${page+1<pages?'':'disabled'}>下一页</button>`:'';
  }
  $('filter').onchange=e=>{filter=e.target.value;page=0;renderLedger();};
  $('period').onclick=e=>{
    const el=e.target.closest('button[data-days]');
    if(!el)return;
    days=Number(el.dataset.days); page=0;
    for(const b of $('period').querySelectorAll('button')) b.setAttribute('aria-pressed',String(b===el));
    render();
  };
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    if(btn.dataset.opinion) {
      e.preventDefault();
      opinions(btn.dataset);
      return;
    }
    if(btn.dataset.code) {
      e.preventDefault();
      const l=data.latest;
      const trade=btn.dataset.buyDay
        ? visible.find(r=>r.buy_day===btn.dataset.buyDay && r.code===btn.dataset.code)
        : (l.live || l.state==='pending') && l.code===btn.dataset.code
          ? {state:l.state, code:l.code, buy_day:l.day, buy:l.price, preview:l.preview,
              time:(l.price_at||l.quote_at)?.slice(11,16)||l.time, live:l.live} : undefined;
      window.openStockChart(btn.dataset.code,btn.dataset.name,trade);
    }
    if(btn.dataset.step){
      page+=Number(btn.dataset.step);renderLedger();
      document.querySelector('.history').scrollIntoView({block:'start',behavior:'instant'});
    }
  });
  $('theme').onclick=()=>{
    const root=document.documentElement;
    root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
    try { localStorage.setItem('strategy-theme',root.dataset.theme); } catch {}
  };
  async function load(poll=false) {
    if(busy||document.hidden)return;
    busy=true;clearTimeout(timer);
    const request=new AbortController();
    const timeout=setTimeout(()=>request.abort(),30000);
    try{
      const url=staticPage ? 'data/strategy.json?t='+Math.floor(Date.now()/60000)
        : poll===true?'api/strategy?poll=1':'api/strategy';
      const res=await fetch(url,{cache:'no-store',signal:request.signal});
      if(!res.ok)throw new Error();
      const next=await res.json();
      if(next.strategy && !next.strategy.includes('新版增强')){
        $('workspace').hidden=true;
        $('notice').hidden=false;
        $('notice').textContent='正在切换新版增强，等待回放更新…';
        timer=setTimeout(load,15000);
        return;
      }
      // A delayed CDN response must never roll a confirmed pick back to a preview.
      if(staticPage && data?.checked_at && next.checked_at<data.checked_at){
        signal();
        timer=setTimeout(load,60000);
        return;
      }
      if(data?.latest.live && !data.latest.preview && data.latest.day===next.latest.day &&
         (next.latest.preview || next.latest.code!==data.latest.code || next.checked_at<data.checked_at)){
        timer=setTimeout(load,staticPage?60000:20000);
        return;
      }
      const changed=!data||data.revision!==next.revision||data.start!==next.start;
      data=next;
      $('workspace').hidden=false;
      const stale=data.as_of<data.target || data.daily_error;
      const missing=data.mode==='dashboard' && !data.latest.live && data.as_of<data.checked_at?.slice(0,10);
      const currentLive=data.latest?.live && data.latest?.day===data.checked_at?.slice(0,10);
      const message=data.sample_error || (missing&&!data.sampling&&data.checked_at.slice(11,16)>'14:50')
        ? '最新分时行情尚未核实，等待更新。'
        : data.sampling && data.mode==='preview' ? '盘中计算中，暂未出信号。符合条件时会自动显示股票。'
        : currentLive ? (data.sampling?'正在更新盘中行情，当前结果保持不变':'')
        : stale?(!staticPage && data.updating?'正在更新行情':'等待行情更新')+'，当前结算至 '+data.as_of:'';
      $('notice').hidden=!message;
      $('notice').textContent=message;
      if (staticPage) {
        // Only the publishing computer knows when the snapshot was generated.
        const generated=data.checked_at?.replace('T',' ');
        $('checked').textContent=generated?'同步 '+generated.slice(5,16):'同步时间未知';
        $('checked').title=generated?'本机生成时间（北京时间） '+generated:'';
      } else {
        $('checked').textContent=data.sampling?'更新中…':data.checked_at?'刷新 '+data.checked_at.slice(11):'';
      }
      signal();
      if(changed)render();
      if (staticPage) {
        timer=setTimeout(load,60000);
        return;
      }
      const t=new Date(Date.now()+8*3600000);
      const minute=t.getUTCHours()*60+t.getUTCMinutes();
      const intraday=minute>=890&&minute<=896&&t.getUTCDay()%6!==0;
      const tracking=data.sampling||missing&&minute===890;
      const delay=tracking?2000:data.mode==='preview'?60000:intraday?20000:stale?45000:300000;
      timer=setTimeout(()=>load(tracking || data.updating),delay);
    }catch{
      if(data)signal();
      $('notice').hidden=false;
      $('notice').innerHTML=(data?'更新暂时不可用，仍显示上次数据。':'暂时无法读取尾盘记录。')+' <button>重试</button>';
      $('notice').querySelector('button').onclick=load;
      timer=setTimeout(load,60000);
    }finally{clearTimeout(timeout);busy=false;}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(data)signal();load();}});
  window.addEventListener('focus',load);
  load();
})();
