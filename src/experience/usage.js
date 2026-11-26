import { ufRawGet, ufRawSet, ufStore } from '../storage';
import { getCfg, ufModelOf } from './model.js';

export function ufLedger(){
  const L = ufStore.get('usage', null);
  return (L && L.tot && L.items) ? L
       : { tot:{ n:0, ok:0, fail:0, p:0, c:0, unk:0 }, items:[] };
}

export function ufLedgerSave(L){ ufStore.set('usage', L); }

export function ufUse(model, usage, ok, err){
  try{
    const c = getCfg();

    const m = String(model || ufModelOf(c.model));
    const p = (usage && typeof usage.prompt_tokens === 'number') ? usage.prompt_tokens : null;
    const q = (usage && typeof usage.completion_tokens === 'number') ? usage.completion_tokens : null;
    const L = ufLedger();
    L.tot.n++;
    if(ok){
      L.tot.ok++;
      if(p != null) L.tot.p += p;
      if(q != null) L.tot.c += q;
      if(p == null && q == null) L.tot.unk++;
    }else{
      L.tot.fail++;
    }
    L.items.push({ t:Date.now(), m:m, p:p, c:q, ok:!!ok, e:ok ? '' : String(err == null ? '' : err).slice(0, 90) });
    if(L.items.length > 2000) L.items.splice(0, L.items.length - 2000);
    ufLedgerSave(L);
  }catch(e){}
}

/* ---------- 单价表（用户自己填） ----------
   结构：{ 'deepseek-v4-flash': { i:2, o:8, cur:'CNY', at:1730000000000 } }
   i / o = 每 100 万 token 的价格。 */
export function ufPrices(){ const o = ufRawGet('prices', null); return (o && typeof o === 'object') ? o : {}; }

export function ufPricesSave(o){ ufRawSet('prices', o); }

/* 一条记录能算出钱吗？算不出就返回 null —— 界面显示「未设单价」 */
export function ufCostOf(it, pr){
  if(!pr) return null;
  if(it.p == null && it.c == null) return null;
  const i = (typeof pr.i === 'number' && isFinite(pr.i)) ? pr.i : null;
  const o = (typeof pr.o === 'number' && isFinite(pr.o)) ? pr.o : null;
  if(i == null && o == null) return null;
  return ((it.p || 0) / 1e6 * (i || 0)) + ((it.c || 0) / 1e6 * (o || 0));
}

export function ufMoney(x, cur){
  if(x == null || !isFinite(x)) return null;
  const a = Math.abs(x);
  const d = a >= 1 ? 2 : (a >= 0.01 ? 4 : 6);
  return (cur === 'USD' ? '$' : '¥') + x.toFixed(d);
}

export function ufNum(n){
  n = Number(n) || 0;
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function ufDayOf(ts){
  const d = new Date(ts);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

export function ufWhen(ts){
  const d = new Date(ts);
  if(isNaN(d.getTime())) return '';
  return ufDayOf(ts) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}

export function ufEsc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
    return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
  });
}
