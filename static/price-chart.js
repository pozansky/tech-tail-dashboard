/* Local daily and five-minute candles, optionally focused on a simulated trade. */
(() => {
  'use strict';

  let active;
  const periods = [5, 10, 20];
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const price = value => value == null ? '—' : value.toFixed(2);
  const volume = (value, unit) =>
    (value >= 1e8 ? (value / 1e8).toFixed(2) + '亿' :
      value >= 1e4 ? (value / 1e4).toFixed(2) + '万' : Math.round(value).toLocaleString('zh-CN')) + unit;

  function addStyles() {
    if (document.getElementById('price-chart-style')) return;
    const style = document.createElement('style');
    style.id = 'price-chart-style';
    style.textContent = `
      #price-chart {
        --pc-ink:var(--text,var(--text-primary,#243144));
        --pc-sub:var(--muted,var(--text-secondary,#637187));
        --pc-grid:var(--line,var(--glass-border,#dce2eb));
        --pc-focus:var(--accent,var(--accent-teal,#2564bc));
        --pc-red:var(--up,#dc5656); --pc-green:var(--down,#14967a);
        --pc-ma5:var(--pc-focus); --pc-ma10:#c48a28; --pc-ma20:#9980d1;
        position:fixed; inset:0; margin:auto; padding:0;
        width:min(960px,96vw); max-width:96vw; max-height:94vh; max-height:94dvh;
        background:var(--surface,var(--bg-card,#fff)); color:var(--pc-ink);
        border:1px solid var(--pc-grid); border-radius:18px; box-shadow:0 20px 80px #10192638;
        font:inherit; font-size:13px; font-variant-numeric:tabular-nums;
        overscroll-behavior:contain;
      }
      #price-chart::backdrop { background:rgba(12,20,33,.50); }
      #price-chart [hidden] { display:none!important }
      #price-chart .pc-panel { padding:20px 24px 16px }
      #price-chart :is(.pc-head,.pc-stock,.pc-ranges,.pc-stats,.pc-ma,.pc-foot) {
        display:flex; align-items:center; gap:12px; flex-wrap:wrap;
      }
      #price-chart .pc-head { border-bottom:1px solid var(--pc-grid); padding-bottom:14px }
      #price-chart .pc-stock { gap:8px; margin-right:auto }
      #price-chart .pc-name { font-size:19px; font-weight:650; line-height:1.4 }
      #price-chart :is(.pc-code,.pc-adjust,.pc-stats,.pc-foot,.pc-status) { color:var(--pc-sub) }
      #price-chart .pc-adjust { font-size:12px; border-left:1px solid var(--pc-grid); padding-left:8px }
      #price-chart button {
        font:inherit; font-weight:500; color:var(--pc-sub); border:0; background:none;
        padding:6px 11px; cursor:pointer; border-radius:7px; line-height:1.5;
      }
      #price-chart button:hover { color:var(--pc-focus) }
      #price-chart :focus-visible { outline:2px solid var(--pc-focus); outline-offset:2px }
      #price-chart .pc-ranges { background:var(--bg,var(--bg-deep,#f1f4f8)); padding:3px; border-radius:9px; gap:2px }
      #price-chart .pc-ranges [aria-pressed=true] {
        background:var(--surface,var(--bg-card,#fff)); color:var(--pc-focus);
        box-shadow:0 1px 4px #121e3220; font-weight:650;
      }
      #price-chart .pc-close { width:34px; height:34px; font-size:24px; line-height:1; padding:0 }
      #price-chart .pc-status { text-align:center; padding:75px 0 }
      #price-chart .pc-status button { color:var(--pc-focus); margin-left:8px }
      #price-chart .pc-trade {
        display:flex; align-items:center; gap:8px 22px; flex-wrap:wrap;
        margin:12px 0 0; padding:11px 14px; border-radius:10px;
        background:var(--bg,var(--bg-deep,#f1f4f8));
      }
      #price-chart .pc-trade button {
        display:flex; align-items:center; gap:7px; padding:0; color:var(--pc-sub); font-size:12px;
      }
      #price-chart .pc-trade button:hover { text-decoration:underline }
      #price-chart .pc-trade b { font-weight:650; font-size:14px }
      #price-chart .pc-trade .pc-buy b { color:var(--pc-red) }
      #price-chart .pc-trade .pc-sell b { color:var(--pc-green) }
      #price-chart .pc-net { margin-left:auto; font-size:12px; color:var(--pc-sub) }
      #price-chart .pc-pending { margin-left:auto; color:var(--pc-focus); font-weight:600 }
      #price-chart .pc-net b { margin-left:8px; font-size:16px }
      #price-chart .pc-minutes { margin-left:auto; font-size:12px; color:var(--pc-focus); padding:2px 1px }
      #price-chart .pc-missing { color:var(--pc-sub); font-size:12px; margin-top:8px }
      #price-chart .pc-stats { margin:14px 0 8px; gap:6px 18px }
      #price-chart .pc-stats b { color:var(--pc-ink); font-weight:600; margin-left:4px }
      #price-chart .pc-stats time { color:var(--pc-ink); font-weight:600 }
      #price-chart .pc-ma { gap:14px; font-size:12px }
      #price-chart .pc-ma span::before {
        display:inline-block; content:''; vertical-align:middle; height:2px; width:12px;
        border-radius:1px; margin-right:5px; background:currentColor;
      }
      #price-chart .pc-layers {display:flex;align-items:center;gap:5px 7px;flex-wrap:wrap;margin-top:10px;font-size:12px}
      #price-chart .pc-layers small {font-size:11px;color:var(--pc-sub)}
      #price-chart .pc-layers button {padding:3px 7px;border:1px solid var(--pc-grid);font-size:12px}
      #price-chart .pc-layers button[aria-pressed=true] {color:var(--layer);border-color:currentColor;background:color-mix(in srgb,currentColor 7%,transparent)}
      #price-chart .pc-layers button:before {content:'';display:inline-block;width:10px;border-bottom:2px solid currentColor;vertical-align:middle;margin-right:4px}
      #price-chart .pc-plot {
        position:relative; margin:8px 0; height:clamp(235px,51vh,495px);
        user-select:none; touch-action:none; cursor:crosshair;
      }
      #price-chart .pc-plot svg { display:block; width:100%; height:100%; overflow:visible; pointer-events:none }
      #price-chart .pc-plot text { font-family:inherit; font-size:11px; fill:var(--pc-sub) }
      #price-chart .pc-plot .pc-pin text { fill:var(--surface,#fff); font-size:12px; font-weight:650 }
      #price-chart .pc-foot { justify-content:space-between; font-size:12px; gap:4px 12px }
      @media (max-width:600px) {
        #price-chart .pc-panel { padding:14px 13px }
        #price-chart .pc-head { gap:9px; padding-bottom:10px }
        #price-chart .pc-ranges { order:3; width:100% }
        #price-chart .pc-ranges button { flex:1 }
        #price-chart .pc-name { font-size:17px }
        #price-chart .pc-trade { display:grid; grid-template-columns:1fr auto; gap:6px; padding:9px 8px }
        #price-chart .pc-trade button { gap:5px; font-size:11px }
        #price-chart .pc-trade b { font-size:12px }
        #price-chart .pc-net { grid-column:2; grid-row:1 / 3; text-align:right }
        #price-chart .pc-net b { display:block; margin:3px 0 0; font-size:14px }
        #price-chart .pc-minutes { margin-left:0 }
        #price-chart .pc-stats { font-size:12px; gap:6px 12px }
        #price-chart .pc-ma { font-size:11px; gap:8px }
        #price-chart .pc-ma span::before { width:8px; margin-right:3px }
        #price-chart .pc-layers {display:flex;align-items:center;gap:5px 7px;flex-wrap:wrap;margin-top:10px;font-size:12px}
      #price-chart .pc-layers small {font-size:11px;color:var(--pc-sub)}
      #price-chart .pc-layers button {padding:3px 7px;border:1px solid var(--pc-grid);font-size:12px}
      #price-chart .pc-layers button[aria-pressed=true] {color:var(--layer);border-color:currentColor;background:color-mix(in srgb,currentColor 7%,transparent)}
      #price-chart .pc-layers button:before {content:'';display:inline-block;width:10px;border-bottom:2px solid currentColor;vertical-align:middle;margin-right:4px}
      #price-chart .pc-plot { height:clamp(240px,44vh,415px) }
      }
    `;
    document.head.append(style);
  }

  function prepare(bars, minute = false, raw = false) {
    const rows = bars.map(bar => {
      const row = {day:String(bar.day).slice(0, minute ? 16 : 10), volume:Number(bar.volume)};
      for (const key of ['open', 'high', 'low', 'close']) row[key] = Number(bar[raw ? 'raw_' + key : key]);
      return row;
    }).filter(bar => (minute ? /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/ : datePattern).test(bar.day)
      && [bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite)
      && bar.low > 0 && bar.low <= Math.min(bar.open, bar.close)
      && bar.high >= Math.max(bar.open, bar.close) && bar.volume >= 0);
    // Calculate on the full history so shortening the view does not reset the averages.
    for (const n of periods) {
      let total = 0;
      rows.forEach((row, i) => {
        total += row.close - (rows[i - n]?.close || 0);
        if (i >= n - 1) row[n] = total / n;
      });
    }
    return rows;
  }

  window.closeStockChart = () => {
    if (!active) return;
    const {dialog, request, observer} = active;
    active = null;
    request.abort();
    observer.disconnect();
    dialog.close();
    dialog.remove();
  };

  window.openStockChart = async (code, name, trade) => {
    code = String(code).trim();
    if (!/^\d{6}$/.test(code)) return;
    const validBuy = trade && (!trade.code || trade.code === code) && datePattern.test(trade.buy_day)
      && Number.isFinite(trade.buy) && trade.buy > 0;
    const pending = validBuy && trade.state === 'pending';
    const filled = validBuy && trade.state === 'filled' && datePattern.test(trade.sell_day)
      && trade.buy_day < trade.sell_day && Number.isFinite(trade.sell) && trade.sell > 0 && Number.isFinite(trade.net);
    const signal = validBuy && trade.live && !pending && !filled;
    const located = pending || filled || signal;
    const eventTime = trade?.live && /^\d\d:\d\d$/.test(trade.time) ? trade.time : '14:50';
    const marker = signal ? (trade.preview ? '预选' : '信号') : '买';
    const status = pending ? '待卖出' : trade?.preview ? '盘中预选' :
      trade?.state==='unfilled' ? '未成交' : '待核验';
    window.closeStockChart();
    addStyles();
    const dialog = document.createElement('dialog');
    dialog.id = 'price-chart';
    dialog.setAttribute('aria-labelledby', 'pc-title');
    dialog.innerHTML = `
      <div class="pc-panel">
        <div class="pc-head">
          <div class="pc-stock" id="pc-title">
            <strong class="pc-name"></strong><span class="pc-code"></span>
            <span class="pc-adjust">日线</span>
          </div>
          <div class="pc-ranges" role="group" aria-label="图表区间" hidden>
            ${located ? `<button data-days="36" aria-pressed="true">${signal?'信号附近':'交易附近'}</button>
              <button data-days="5" aria-pressed="false" hidden>5 分钟</button>
              <button data-days="0" aria-pressed="false">完整日线</button>`
              : [60,120,250].map(d => `<button data-days="${d}" aria-pressed="${d === 60}">${d} 日</button>`).join('')}
          </div>
          <button class="pc-close" aria-label="关闭日线图" autofocus>×</button>
        </div>
        <div class="pc-status" role="status"><span>正在读取本地日线…</span><button hidden>重试</button></div>
        <div class="pc-content" hidden>
          <div class="pc-trade" hidden>
            <button class="pc-buy" title="定位${marker}"><b>${marker}</b><span></span><b class="pc-value"></b></button>
            ${pending || signal ? `<span class="pc-pending">${status}</span>` : `
              <button class="pc-sell" title="定位卖出"><b>卖</b><span></span><b class="pc-value"></b></button>
              <span class="pc-net">净收益<b></b></span>`}
          </div>
          <div class="pc-missing" hidden></div>
          <div class="pc-stats">
            <time></time><strong class="pc-change"></strong>
            ${['开','高','低','收','量'].map(label => `<span>${label}<b></b></span>`).join('')}
          </div>
          <div class="pc-ma">${periods.map(n => `<span style="color:var(--pc-ma${n})"></span>`).join('')}
            <button class="pc-minutes" hidden>查看买入后 5 分钟 ↗</button>
          </div>
          <div class="pc-layers" hidden><small></small></div>
          <div class="pc-plot" role="slider" aria-label="行情，左右方向键切换" tabindex="0"></div>
          <div class="pc-foot"><span></span><span>滑动或用 ← → 查看行情</span></div>
        </div>
      </div>`;
    const find = selector => dialog.querySelector(selector);
    find('.pc-name').textContent = name || '个股行情';
    find('.pc-code').textContent = code;
    const plot = find('.pc-plot');
    const stats = [...dialog.querySelectorAll('.pc-stats b')];
    const legends = [...dialog.querySelectorAll('.pc-ma span')];
    let all = [], minutes = [], bars = [], unit = '手', days = located ? 36 : 60, index = -1, geometry;
    let raw = false, offset = 0, focus = 0;
    const layers = [];
    const tools = find('.pc-layers');
    function initLayers(chart) {
      if(!raw || !chart?.layers?.length || chart.as_of>trade.buy_day)return;
      const colors=['#1381e6','#e47518','#099b85','#ce4a8d','#885ed5','#478a23','#a45d38','#7186a7'];
      const dates=new Map(all.map((b,i)=>[b.day,i]));
      find('.pc-layers small').textContent='画线截至 '+chart.as_of.slice(5)+(chart.as_of===trade.buy_day?' '+eventTime:' 收盘');
      for(const item of chart.layers) {
        const shapes=item.shapes.map(s=>({...s,i:dates.get(s.start),j:dates.get(s.end)}))
          .filter(s=>s.i<s.j && s.end<=chart.as_of && Number.isFinite(s.a) && Number.isFinite(s.b));
        if(!shapes.length)continue;
        const button=document.createElement('button');
        const layer={shapes,color:colors[layers.length%colors.length],on:layers.length<2};
        button.textContent=item.label;
        button.style.cssText='--layer:'+layer.color;
        button.setAttribute('aria-pressed',String(layer.on));
        button.onclick=()=>{
          layer.on=!layer.on;
          button.setAttribute('aria-pressed',String(layer.on));
          draw();
        };
        tools.append(button);
        layers.push(layer);
      }
    }
    function visibleLayers(){
      return layers.filter(l=>l.on).map(layer=>({
        color:layer.color,
        shapes:layer.shapes.flatMap(s=>{
          const start=Math.max(offset,s.i), end=Math.min(offset+bars.length-1,s.j);
          if(end<=start)return [];
          const at=i=>s.a+(s.b-s.a)*(i-s.i)/(s.j-s.i);
          return [{i:start-offset,j:end-offset,zone:s.zone,a:s.zone?s.a:at(start),b:s.zone?s.b:at(end)}];
        })
      }));
    }
    function drawLayers(active,x,y) {
      return active.map(({color,shapes})=>{
        const lines=shapes.filter(s=>!s.zone);
        let svg='';
        if(lines.length===2) {
          const [a,b]=lines;
          svg+=`<polygon points="${x(a.i)},${y(a.a)} ${x(a.j)},${y(a.b)} ${x(b.j)},${y(b.b)} ${x(b.i)},${y(b.a)}" fill="${color}" fill-opacity=".065" stroke="none"/>`;
        }
        for(const s of shapes){
          svg+=s.zone
            ? `<rect x="${x(s.i)}" y="${y(s.b)}" width="${x(s.j)-x(s.i)}" height="${Math.max(1,y(s.a)-y(s.b))}" fill="${color}" fill-opacity=".1" stroke-dasharray="5 3"/>`
            : `<path d="M${x(s.i)} ${y(s.a)}L${x(s.j)} ${y(s.b)}" stroke-width="2" stroke-linecap="round"/>`;
        }
        return `<g class="pc-stocky" stroke="${color}" fill="none">${svg}</g>`;
      }).join('');
    }
    const events = [];
    if (located) events.push({key:'buy', label:marker, date:trade.buy_day, value:trade.buy, color:'var(--pc-red)'});
    if (filled) events.push({key:'sell', label:'卖', date:trade.sell_day, value:trade.sell, color:'var(--pc-green)'});
    const position = event => bars.findIndex(bar => bar.day === event.date + (days === 5 ? ' 14:50' : ''));
    if (located) {
      find('.pc-trade').hidden = false;
      for (const event of events) {
        const selector = '.pc-' + event.key;
        find(selector + ' span').textContent = event.date + ' ' + eventTime;
        find(selector + ' .pc-value').textContent = '¥' + price(event.value);
        find(selector).onclick = () => {
          const i = position(event);
          if (i >= 0) inspect(i);
        };
      }
    }
    if (filled) {
      find('.pc-net b').textContent = (trade.net > 0 ? '+' : '') + price(trade.net) + '%';
      find('.pc-net b').style.color = trade.net > 0 ? 'var(--pc-red)' : trade.net < 0 ? 'var(--pc-green)' : '';
    }
    const request = new AbortController();
    const observer = new ResizeObserver(() => draw());
    active = {dialog, request, observer};
    find('.pc-close').onclick = window.closeStockChart;
    dialog.onclick = event => { if (event.target === dialog) window.closeStockChart(); };
    dialog.oncancel = event => { event.preventDefault(); window.closeStockChart(); };
    find('.pc-status button').onclick = () => window.openStockChart(code, name, trade);
    find('.pc-minutes').onclick = () => {
      find('[data-days="5"]').click();
      const next = bars.findIndex(bar => bar.day === trade.buy_day + ' 14:55');
      if (next >= 0) inspect(next);
    };
    find('.pc-ranges').onclick = event => {
      const selected = event.target.closest('[data-days]');
      if (!selected) return;
      days = Number(selected.dataset.days);
      for (const button of selected.parentNode.children) {
        button.setAttribute('aria-pressed', String(button === selected));
      }
      draw();
    };
    document.body.append(dialog);
    dialog.showModal();

    function draw() {
      if (!all.length || !plot.clientWidth || !plot.clientHeight) return;
      const intraday = days === 5;
      if (intraday) {
        offset = 0;
        bars = minutes;
      } else if (located && days === 36) {
        const first = all.findIndex(bar => bar.day === trade.buy_day);
        const last = filled ? all.findIndex(bar => bar.day === trade.sell_day) : first;
        const center = first < 0 ? last : last < 0 ? first : (first + last) / 2;
        offset = Math.max(0, Math.min(all.length - days, Math.round(center - (days - 1) / 2)));
        bars = center < 0 ? all : all.slice(offset, offset + days);
      } else {
        offset = days ? Math.max(0, all.length - days) : 0;
        bars = all.slice(offset);
      }
      const marks = events.map(event => ({...event, i:position(event)})).filter(event => event.i >= 0);
      focus = marks[0]?.i ?? bars.length - 1;
      const missing = find('.pc-missing');
      missing.hidden = marks.length === events.length;
      missing.textContent = missing.hidden ? '' : '当前区间缺少对应行情，仅标注可核验的交易时间。';
      find('.pc-adjust').textContent = intraday ? '5 分钟 · 原价' : raw ? (trade?.live?'盘中日线 · 原价':'日线 · 原价') : '日线 · 前复权';
      const w = plot.clientWidth, h = plot.clientHeight;
      const top = marks.length ? 34 : 14, bottom = Math.floor((h - 26) * .76) - (marks.length ? 18 : 0);
      const base = h - 23, volumeTop = bottom + (marks.length ? 38 : 21);
      const maxVolume = Math.max(1, ...bars.map(row => row.volume));
      const values = bars.flatMap(bar => [bar.high, bar.low, ...periods.map(n => bar[n])]).filter(Number.isFinite);
      for(const mark of marks)values.push(mark.value);
      tools.hidden=intraday||!layers.length;
      const activeLayers=intraday?[]:visibleLayers();
      for(const layer of activeLayers)for(const s of layer.shapes)values.push(s.a,s.b);
      const min = Math.min(...values), max = Math.max(...values);
      const padding = Math.max((max - min) * .055, .02);
      const lower = Math.max(0, min - padding), upper = max + padding;
      const right = w - Math.max(53, Math.ceil(price(upper).length * 7.3 + 12));
      const step = right / bars.length, body = Math.max(.7, Math.min(12, step * .70));
      const x = i => (i + .5) * step;
      const y = value => top + (upper - value) * (bottom - top) / (upper - lower);
      geometry = {step, x, y};
      let html = '';
      for (const mark of marks) {
        const width = Math.max(5, step);
        html += `<rect x="${x(mark.i)-width/2}" y="${top}" width="${width}" height="${base-top}" fill="${mark.color}" opacity=".09"/>`;
      }
      if (intraday && filled) {
        const split = bars.findIndex(bar => bar.day.startsWith(trade.sell_day));
        if (split > 0) {
          html += `<path d="M${split*step} ${top}V${base}" stroke="var(--pc-sub)" opacity=".6" stroke-dasharray="4 4"/>`;
        }
      }
      for (let k = 0; k <= 4; k++) {
        const value = upper - (upper - lower) * k / 4;
        const yy = y(value);
        html += `<path d="M0 ${yy}H${right}" stroke="var(--pc-grid)"/>
          <text x="${w}" y="${yy+4}" text-anchor="end">${price(value)}</text>`;
      }
      html += `<path d="M0 ${volumeTop}H${right}M0 ${base}H${right}" stroke="var(--pc-grid)"/>
        <text x="${w}" y="${volumeTop+4}" text-anchor="end">成交量</text>`;
      if (intraday) {
        for (const event of events) {
          const positions = bars.flatMap((bar, i) => bar.day.startsWith(event.date) ? [i] : []);
          if (!positions.length) continue;
          const center = x((positions[0] + positions.at(-1)) / 2);
          html += `<text x="${center}" y="${h-4}" text-anchor="middle">${event.date.slice(5)}</text>`;
        }
      } else {
        const labels = Math.min(bars.length, Math.max(2, Math.min(7, Math.floor(right / 83))));
        for (let j = 0; j < labels; j++) {
          const i = Math.round((bars.length - 1) * j / Math.max(labels - 1, 1));
          const align = j === 0 ? 'start' : j === labels - 1 ? 'end' : 'middle';
          html += `<text x="${x(i)}" y="${h-4}" text-anchor="${align}">${bars[i].day.slice(5)}</text>`;
        }
      }
      bars.forEach((bar, i) => {
        const color = bar.close >= bar.open ? 'var(--pc-red)' : 'var(--pc-green)';
        const middle = x(i), left = middle - body / 2;
        const candleTop = y(Math.max(bar.open, bar.close));
        const height = Math.max(1, Math.abs(y(bar.open) - y(bar.close)));
        const volHeight = (base - volumeTop) * bar.volume / maxVolume;
        html += `<path d="M${middle} ${y(bar.high)}V${y(bar.low)}" stroke="${color}"/>
          <rect x="${left}" y="${candleTop}" width="${body}" height="${height}" fill="${color}"/>
          <rect x="${left}" y="${base-volHeight}" width="${body}" height="${volHeight}" fill="${color}" opacity=".62"/>`;
      });
      for (const n of periods) {
        const points = bars.map((bar, i) => bar[n] == null ? '' : x(i) + ',' + y(bar[n])).join(' ');
        if (points.trim()) html += `<polyline points="${points}" fill="none" stroke="var(--pc-ma${n})" stroke-width="1.35" stroke-linejoin="round"/>`;
      }
      html+=drawLayers(activeLayers,x,y);
      // Keep labels on opposite sides even when consecutive dates are only a pixel apart.
      for (const mark of marks) {
        const bar = bars[mark.i], xx = x(mark.i);
        const text = mark.label + ' ' + (intraday ? '14:50' : mark.date.slice(5));
        const width = signal ? 82 : 68, left = Math.max(0, Math.min(right - width, xx - width / 2));
        const isBuy = mark.key === 'buy';
        const labelY = isBuy ? bottom + 18 : top - 18;
        // A historical fill is unadjusted. Never plot it against an adjusted price scale.
        const precise = (raw || intraday) && mark.value >= bar.low - .0001 && mark.value <= bar.high + .0001;
        const yy = y(precise ? mark.value : isBuy ? bar.low : bar.high);
        html += `<g class="pc-pin pc-pin-${mark.key}">
          <path d="M${xx} ${labelY}V${yy}" stroke="${mark.color}" stroke-width="1.6" stroke-dasharray="3 2"/>
          <circle cx="${xx}" cy="${yy}" r="4.5" fill="${mark.color}" stroke="var(--surface,#fff)" stroke-width="1.5"/>
          <rect x="${left}" y="${labelY-11}" width="${width}" height="22" rx="6" fill="${mark.color}"/>
          <text x="${left+width/2}" y="${labelY+4}" text-anchor="middle">${text}</text>
        </g>`;
      }
      plot.innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${w} ${h}">${html}
        <g class="pc-guide" stroke="var(--pc-sub)" stroke-dasharray="3 3">
          <line y1="${top}" y2="${base}"/><line x1="0" x2="${right}"/>
          <circle r="3.5" stroke-dasharray="none" stroke="var(--pc-ink)" fill="var(--pc-focus)"/>
        </g></svg>`;
      find('.pc-foot span').textContent = intraday ? `${pending ? '买入日' : '两日'}分时 · ${bars.length} 根 5 分钟线` :
        `${bars[0].day} 至 ${bars.at(-1).day} · ${bars.length} 个交易日`;
      plot.setAttribute('aria-valuemin', '1');
      plot.setAttribute('aria-valuemax', String(bars.length));
      inspect(focus, false);
    }

    function inspect(i, show = true) {
      index = Math.max(0, Math.min(i, bars.length - 1));
      const bar = bars[index], previous = (days === 5 ? minutes : all)[offset + index - 1];
      const delta = previous ? (bar.close / previous.close - 1) * 100 : null;
      const change = find('.pc-change');
      change.textContent = delta == null ? '' : `${delta > 0 ? '+' : ''}${price(delta)}%`;
      change.style.color = delta > 0 ? 'var(--pc-red)' : delta < 0 ? 'var(--pc-green)' : 'var(--pc-sub)';
      find('time').textContent = bar.day;
      const values = [price(bar.open), price(bar.high), price(bar.low), price(bar.close), volume(bar.volume, unit)];
      stats.forEach((element, k) => { element.textContent = values[k]; });
      stats[4].title = bar.volume.toLocaleString('zh-CN', {maximumFractionDigits:2}) + unit;
      legends.forEach((element, k) => { element.textContent = `MA${periods[k]}  ${price(bar[periods[k]])}`; });
      plot.setAttribute('aria-valuenow', String(index + 1));
      plot.setAttribute('aria-valuetext', find('.pc-stats').textContent.trim());
      const guide = find('.pc-guide');
      guide.style.display = show ? '' : 'none';
      if (!show) return;
      const [vertical, horizontal, point] = guide.children;
      const xx = geometry.x(index), yy = geometry.y(bar.close);
      vertical.setAttribute('x1', xx);
      vertical.setAttribute('x2', xx);
      horizontal.setAttribute('y1', yy);
      horizontal.setAttribute('y2', yy);
      point.setAttribute('cx', xx);
      point.setAttribute('cy', yy);
    }

    plot.onpointerdown = event => {
      plot.setPointerCapture(event.pointerId);
      plot.onpointermove(event);
    };
    plot.onpointermove = event => {
      if (!geometry) return;
      const offset = event.clientX - plot.getBoundingClientRect().left;
      inspect(Math.floor(offset / geometry.step));
    };
    plot.onpointerleave = event => {
      if (event.pointerType === 'mouse' && bars.length) inspect(focus, false);
    };
    plot.onkeydown = event => {
      const keys = {ArrowLeft:index - 1, ArrowRight:index + 1, Home:0, End:bars.length - 1};
      if (bars.length && Object.hasOwn(keys, event.key)) {
        event.preventDefault();
        inspect(keys[event.key]);
      }
    };

    const timer = setTimeout(() => request.abort(), 15000);
    try {
      const staticPage = document.documentElement.dataset.static === 'true';
      const query = 'code=' + code + (filled ? '&buy_day=' + trade.buy_day : '');
      const url = staticPage ? 'data/prices/' + code + '.json?t=' + Math.floor(Date.now()/60000)
        : '/api/local-prices?' + query;
      const response = await fetch(url, {signal:request.signal, cache:'no-store'});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (active?.dialog !== dialog) return;
      if (String(data.code) !== code || !Array.isArray(data.bars)) throw new Error();
      raw = located && data.bars.every(bar => ['open','high','low','close'].every(k => Number(bar['raw_' + k]) > 0));
      all = prepare(data.bars, false, raw);
      if (!all.length) throw new Error();
      if(pending && trade.live && all.at(-1).day===trade.buy_day){
        find('.pc-pending').textContent='信号价 ¥'+price(all.at(-1).close)+' · 待卖出';
      }
      if(located)initLayers(data.stocky?.[trade.buy_day]);
      if (located && Array.isArray(data.minutes)) {
        // Static exports combine every trade in a single file per ticker.
        // Filter before deriving averages so earlier trades cannot leak into this chart.
        minutes = prepare(data.minutes.filter(bar => events.some(event => bar.day.startsWith(event.date))), true);
        const verified = events.every(event => minutes.some(bar => bar.day === event.date + ' 14:50'));
        find('[data-days="5"]').hidden = !verified;
        find('.pc-minutes').hidden = !verified || !minutes.some(bar => bar.day === trade.buy_day + ' 14:55');
        // Before the daily close, the verified minute candle may be the only
        // available record of the purchase. Never synthesize a daily candle.
        if (pending && verified && !all.some(bar => bar.day === trade.buy_day)) {
          days = 5;
          find('[data-days="36"]').hidden = true;
          find('[data-days="36"]').setAttribute('aria-pressed', 'false');
          find('[data-days="5"]').setAttribute('aria-pressed', 'true');
        }
      }
      if (data.volume_unit === '股') unit = '股';
      if (data.name) find('.pc-name').textContent = data.name;
      find('.pc-status').hidden = true;
      find('.pc-ranges').hidden = false;
      find('.pc-content').hidden = false;
      observer.observe(plot);
      draw();
    } catch {
      if (active?.dialog !== dialog) return;
      find('.pc-status').hidden = false;
      find('.pc-ranges').hidden = true;
      find('.pc-content').hidden = true;
      find('.pc-status span').textContent = request.signal.aborted ? '读取日线超时' : '暂时没有可用的本地日线';
      find('.pc-status button').hidden = false;
    } finally {
      clearTimeout(timer);
    }
  };
})();
