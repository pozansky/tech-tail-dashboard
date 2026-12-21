// The time axis is in trading sessions. A return is posted on its settlement date.
(() => {
  'use strict';

  const charts = new WeakMap();
  let nextId = 0;
  const blue = 'var(--accent, #477ee7)';
  const ink = 'var(--text, #283448)';
  const muted = 'var(--muted, #788598)';
  const surface = 'var(--surface, #fff)';
  const line = 'var(--line, #dae1eb)';
  const pct = n => ((n >= 0.005 ? '+' : '') + (Math.abs(n) < 0.005 ? 0 : n).toFixed(2) + '%');
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;

  function series(rows) {
    const timeline = new Map();
    let trades = 0;
    function session(day) {
      if (!timeline.has(day)) timeline.set(day, []);
      return timeline.get(day);
    }
    for (const row of rows || []) {
      if (!row) continue;
      if (datePattern.test(row.buy_day)) session(row.buy_day);
      if (!datePattern.test(row.sell_day)) continue;
      const value = row.net;
      const settled = session(row.sell_day);
      if (row.state!=='filled' || row.data_available === false || !Number.isFinite(value)) continue;
      settled.push(value / 100);
      trades++;
    }
    if (!trades) return [];

    let balance = 0, peak = 0;
    return [...timeline.keys()].sort().map(day => {
      for (const change of timeline.get(day)) {
        balance = change <= -1 ? -Infinity : balance + Math.log1p(change);
        peak = Math.max(peak, balance);
      }
      return {day, gain:100 * Math.expm1(balance), drawdown:100 * Math.expm1(balance - peak)};
    });
  }

  function axis(points, height) {
    let min = 0, max = 0;
    for (const point of points) {
      min = Math.min(min, point.gain);
      max = Math.max(max, point.gain);
    }
    if (max - min < 0.01) { min = -0.01; max = 0.01; }
    const aim = (max - min) / Math.max(3, Math.min(6, Math.round(height / 40)));
    const unit = Math.pow(10, Math.floor(Math.log10(aim)));
    const step = unit * [1, 2, 2.5, 5, 10].find(n => unit * n >= aim);
    const lo = Math.floor(min / step), hi = Math.ceil(max / step);
    const ticks = [];
    for (let i = lo; i <= hi; i++) {
      const value = i * step;
      ticks.push({value, label: (value > 0 ? '+' : '') + Number(value.toPrecision(6)) + '%'});
    }
    return {min:lo * step, max:hi * step, ticks};
  }

  window.drawEquity = function drawEquity(element, rows) {
    if (!element?.replaceChildren) return;
    charts.get(element)?.disconnect();
    charts.delete(element);
    const points = series(rows);
    const trades=rows.filter(r=>r.state==='filled' && r.code && Number.isFinite(r.net));
    const dates=new Map(points.map((p,i)=>[p.day,i]));
    const wrap = document.createElement('div');
    wrap.style.cssText = 'height:100%;width:100%;position:relative;font-size:12px;line-height:1.45;font-variant-numeric:tabular-nums';
    element.replaceChildren(wrap);
    if (!points.length || !points.every(p => Number.isFinite(p.gain))) {
      wrap.style.cssText += ';display:grid;place-items:center;text-align:center;font-size:13px;color:' + muted;
      wrap.textContent = points.length ? '收益超出可显示范围' : '所选区间暂无已结算交易';
      return;
    }

    const id = 'equity-fill-' + (++nextId);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.style.cssText = 'display:block;width:100%;height:100%;overflow:visible';
    svg.setAttribute('aria-label', '已成交的买卖点');
    const tip = document.createElement('div');
    tip.setAttribute('aria-hidden', 'true');
    tip.style.cssText = `display:none;position:absolute;z-index:2;pointer-events:none;box-sizing:border-box;
      width:164px;max-width:100%;padding:10px 12px;border-radius:10px;border:1px solid ${line};
      color:${ink};background:${surface};box-shadow:0 4px 20px rgba(13,32,61,.12);font-size:12px;line-height:1.7`;
    tip.innerHTML = `<b></b><div style="display:flex;justify-content:space-between;color:${muted}">扣费后收益<strong></strong></div>
      <div style="display:flex;justify-content:space-between;color:${muted}">当前回撤<strong></strong></div>`;
    const dateLabel = tip.querySelector('b');
    const [gainLabel, lossLabel] = tip.querySelectorAll('strong');
    const tradeTip=document.createElement('div');
    tradeTip.className='trade-tip';
    tradeTip.hidden=true;
    wrap.append(svg, tip, tradeTip);
    wrap.style.cursor = 'crosshair';
    wrap.style.touchAction = 'pan-y';
    wrap.style.outlineOffset = '3px';
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', '扣费后复利曲线，按方向键逐日查看，按回车打开当天交易');
    wrap.setAttribute('aria-valuemin', '0');
    wrap.setAttribute('aria-valuemax', String(points.length - 1));

    let width, height, x, y, left, right, top, bottom, cursor;
    let index = points.length - 1, visible = false;
    let markers=[];
    let selected=null;
    const price=n=>Number.isFinite(n)?n.toFixed(2):'—';
    const tradeText=r=>r.name+' '+r.code+'，'+r.buy_day+' 买入 '+price(r.buy)+'，'+r.sell_day+' 卖出 '+price(r.sell)+'，净收益 '+pct(r.net);
    const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
    function markersHTML() {
      markers=[];
      return trades.map((r,t)=>['buy','sell'].map(side=>{
        const i=dates.get(r[side+'_day']);
        if(i==null)return '';
        const buy=side==='buy', sign=buy?1:-1;
        const px=x(i), py=y(points[i].gain);
        const color=buy?'var(--up)':'var(--down)';
        // Offset colliding flags only. The start of each stem stays on its own session.
        let mx=px, my=py+sign*12;
        for(let n=0;n<25 && markers.some(m=>Math.abs(mx-m.mx)<12 && Math.abs(my-m.my)<12);n++){
          const offset=(1+Math.floor(n/5))*12;
          const [dx,dy]=[[0,sign],[1,0],[-1,0],[1,sign],[-1,sign]][n%5];
          mx=Math.min(width-7,Math.max(left,px+offset*dx));
          my=Math.min(bottom+11,Math.max(top-11,py+sign*12+offset*dy));
        }
        const k=markers.push({i,t,mx,my,buy})-1;
        return `<g class="trade-flag" data-marker="${k}" role="button" tabindex="0"
           aria-label="${buy?'买点':'卖点'} · ${escape(tradeText(r))}，查看 K 线">
          <path d="M${px} ${py} L${mx} ${my}" stroke="${color}" stroke-opacity=".55" pointer-events="none"/>
          <g transform="translate(${mx} ${my})">
            <circle r="7" fill="transparent"/>
            <path d="${buy?'M0 -5 L5 4 H-5 Z':'M0 5 L5 -4 H-5 Z'}" fill="${color}" stroke="${surface}" stroke-width="1.1" stroke-linejoin="round"/>
          </g>
        </g>`;
      }).join('')).join('');
    }
    function previewTrade(mark) {
      const r=trades[mark.t];
      selected=mark;
      visible=false;
      cursor.style.display='none';
      tip.style.display='none';
      tradeTip.hidden=false;
      tradeTip.innerHTML=`<div><b>${escape(r.name)}</b> <span>${escape(r.code)}</span><strong class="${r.net>0?'up':'down'}">${pct(r.net)}</strong></div>
        <div><span class="up">买入</span> ${r.buy_day.slice(5)}　14:50 <b>${price(r.buy)}</b></div>
        <div><span class="down">卖出</span> ${r.sell_day.slice(5)}　14:50 <b>${price(r.sell)}</b></div>`;
      const w=tradeTip.offsetWidth, h=tradeTip.offsetHeight;
      const tx=mark.mx+w+14<width ? mark.mx+14 : mark.mx-w-14;
      tradeTip.style.left=Math.max(0,Math.min(width-w,tx))+'px';
      tradeTip.style.top=Math.max(0,Math.min(height-h,mark.my-h/2))+'px';
    }
    const openTrade=mark=>{
      const r=trades[mark.t];
      show(mark.i,false);
      window.openStockChart(r.code,r.name,r);
    };
    function targetFlag(event) {
      const flag=event.target.closest?.('[data-marker]');
      return flag ? markers[Number(flag.dataset.marker)] : null;
    }
    function show(i, active = true) {
      tradeTip.hidden=true;
      selected=null;
      index = Math.max(0, Math.min(points.length - 1, i));
      visible = active;
      const p = points[index], px = x(index), py = y(p.gain);
      wrap.setAttribute('aria-valuenow', String(index));
      wrap.setAttribute('aria-valuetext', `${p.day}，扣费后收益 ${pct(p.gain)}，回撤 ${pct(p.drawdown)}`);
      cursor.style.display = active ? '' : 'none';
      tip.style.display = active ? 'block' : 'none';
      if (!active) return;
      cursor.innerHTML = `<path d="M${px},${top}V${bottom} M${left},${py}H${right}" stroke="${blue}" opacity=".48" stroke-dasharray="4 4"/>
        <circle cx="${px}" cy="${py}" r="8" fill="${blue}" opacity=".16"/>
        <circle cx="${px}" cy="${py}" r="4.5" fill="${blue}" stroke="${surface}" stroke-width="2"/>`;
      dateLabel.textContent = p.day;
      gainLabel.textContent = pct(p.gain);
      gainLabel.style.color = p.gain > 0 ? 'var(--up, #d95757)' : p.gain < 0 ? 'var(--down, #198868)' : ink;
      lossLabel.textContent = pct(p.drawdown);
      lossLabel.style.color = p.drawdown < 0 ? 'var(--down, #198868)' : ink;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      const tx = px + w + 14 <= width ? px + 14 : px - w - 14;
      tip.style.left = Math.max(0, Math.min(width-w, tx)) + 'px';
      tip.style.top = Math.max(0, Math.min(height-h, py < height/2 ? py + 14 : py - h - 14)) + 'px';
    }

    function paint() {
      width = wrap.clientWidth || element.clientWidth || 600;
      height = wrap.clientHeight || element.clientHeight || 230;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      top = 20;
      bottom = height - 38;
      const {min, max, ticks} = axis(points, bottom - top);
      left = 12 + Math.max(...ticks.map(t => t.label.length)) * 7;
      right = width - 9;
      x = i => left + i * (right - left) / Math.max(points.length - 1, 1);
      y = value => top + (max - value) * (bottom - top) / (max - min);
      const path = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ',' + y(p.gain).toFixed(2)).join('');
      const end = points.length - 1;
      const grid = ticks.map(({value, label}) => `
        <line x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"
          stroke="${value ? line : muted}" opacity="${value ? .75 : .65}" ${value ? '' : 'stroke-dasharray="4 4"'}/>
        <text x="${left-9}" y="${y(value)+4}" text-anchor="end">${label}</text>`).join('');
      const multiYear = points[0].day.slice(0,4) !== points[end].day.slice(0,4);
      const labelCount = Math.min(points.length, Math.max(2, Math.floor((right-left) / (multiYear ? 105 : 92))));
      const labels = Array.from({length:labelCount}, (_, n) => {
        const i = Math.round(n * end / Math.max(labelCount-1,1));
        const day = points[i].day;
        const stamp = multiYear ? (end > 140 ? day.slice(0,7) : day) : day.slice(5);
        const align = i === 0 ? 'start' : i === end ? 'end' : 'middle';
        return `<text x="${x(i)}" y="${height-6}" text-anchor="${align}">${stamp}</text>`;
      }).join('');
      svg.innerHTML = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${blue}" stop-opacity=".26"/>
          <stop offset="1" stop-color="${blue}" stop-opacity=".025"/>
        </linearGradient></defs>
        <g fill="${muted}" font-size="11">${grid}${labels}</g>
        <path d="${path}L${x(end)},${y(0)}H${left}Z" fill="url(#${id})"/>
        <path d="${path}" fill="none" stroke="${blue}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
        <circle cx="${x(end)}" cy="${y(points[end].gain)}" r="9" fill="${blue}" opacity=".14"/><circle cx="${x(end)}" cy="${y(points[end].gain)}" r="4.5" fill="${blue}" stroke="${surface}" stroke-width="1.5"/>
        ${markersHTML()}
        <g class="equity-cursor" pointer-events="none"></g>`;
      cursor = svg.lastElementChild;
      show(index, visible);
    }

    function pointAt(event) {
      const flag=targetFlag(event);
      if(flag)return previewTrade(flag);
      const rect = wrap.getBoundingClientRect();
      const px = (event.clientX - rect.left) * width / (rect.width || width);
      show(Math.round((px - left) * (points.length - 1) / (right - left)));
    }
    const hide = () => show(index, false);
    wrap.addEventListener('pointermove', pointAt);
    wrap.addEventListener('pointerdown', pointAt);
    wrap.addEventListener('click', event=>{
      const flag=targetFlag(event);
      if(flag)openTrade(flag);
    });
    wrap.addEventListener('focusin',event=>{
      const flag=targetFlag(event);
      if(flag)previewTrade(flag);
    });
    wrap.addEventListener('focusout',hide);
    wrap.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') hide(); });
    wrap.addEventListener('pointercancel', hide);
    wrap.addEventListener('blur', hide);
    wrap.addEventListener('focus', () => show(index));
    wrap.addEventListener('keydown', event => {
      if (event.key === 'Escape') return hide();
      if(event.key==='Enter'||event.key===' '){
        const flag=selected||markers.find(m=>m.i===index);
        if(flag){event.preventDefault();openTrade(flag);}
        return;
      }
      const moves = {ArrowLeft:index-1, ArrowRight:index+1, ArrowUp:index+1, ArrowDown:index-1,
                     Home:0, End:points.length-1, PageUp:index+10, PageDown:index-10};
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      show(moves[event.key]);
    });
    paint();
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        if (!wrap.isConnected) return observer.disconnect();
        if (wrap.clientWidth && (width !== wrap.clientWidth || height !== wrap.clientHeight)) paint();
      });
      charts.set(element, observer);
      observer.observe(wrap);
    }
  };
})();
