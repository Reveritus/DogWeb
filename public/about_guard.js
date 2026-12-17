// Copyright (c) 2023-2026 Oleg Nazaroff 2:50/700
// SPDX-License-Identifier: AGPL-3.0-or-later

(function(_0x1a,_0x2b){
  const _0x3c=(_0x4d)=>{
    const _0x5e=atob(_0x4d),_0x6f=new Uint8Array(_0x5e.length);
    for(let _0x70=0;_0x70<_0x5e.length;_0x70++)
      _0x6f[_0x70]=_0x5e.charCodeAt(_0x70)^_0x1a[_0x70%_0x1a.length]^((_0x70*7+13)&255);
    return new TextDecoder('utf-8').decode(_0x6f);
  };

  let cachedVer = '';
  async function getBuildVer() {
    if (cachedVer) return cachedVer;
    try {
      const r = await fetch('/api/version', { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
        const d = await r.json();
        if (d.version) { cachedVer = d.version; return cachedVer; }
      }
    } catch (e) {}
    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        const k = keys.find(x => x.startsWith('goldweb-'));
        if (k) { cachedVer = k.replace(/^goldweb-(static-v)?/, ''); return cachedVer; }
      } catch (e) {}
    }
    return '';
  }

  async function renderAboutSubInfo() {
    const view = document.getElementById('aboutView');
    if (!view) return;
    const titleId = _0x3c(_0x2b[0][0]);
    const target = document.getElementById(titleId);
    if (!target) return;

    // 1. Строка "(GoldWeb 1.0)" мельче обычным золотым шрифтом
    let legacyEl = document.getElementById('aboutLegacyVerRow');
    if (!legacyEl) {
      legacyEl = document.createElement('div');
      legacyEl.id = 'aboutLegacyVerRow';
      legacyEl.style.cssText = 'color:var(--gold, #f5cb5c);font-size:0.85em;font-weight:normal;margin-top:2px;';
      target.insertAdjacentElement('afterend', legacyEl);
    }
    if (legacyEl.textContent !== '(GoldWeb 1.0)') legacyEl.textContent = '(GoldWeb 1.0)';

    // 2. Строка версии сборки ниже
    const ver = await getBuildVer();
    if (!ver) return;
    let badge = document.getElementById('aboutBuildVerRow');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'aboutBuildVerRow';
      badge.style.cssText = 'color:var(--cyan);font-size:0.85em;margin-top:2px;';
      legacyEl.insertAdjacentElement('afterend', badge);
    }
    if (badge.textContent !== ver) badge.textContent = ver;
  }

  const _0x81=()=>{
    let _0x92=0;
    for(let _0xa3=0;_0xa3<_0x2b.length;_0xa3++){
      const _0xb4=_0x3c(_0x2b[_0xa3][0]),_0xc5=_0x3c(_0x2b[_0xa3][1]);
      const _0xd6=new TextEncoder().encode(_0xc5);
      for(let _0xe7=0;_0xe7<_0xd6.length;_0xe7++)_0x92+=_0xd6[_0xe7];
      const _0xf8=document.getElementById(_0xb4);
      const _0xval=_0xa3===0 ? 'FidoCat 2.0' : _0xc5;
      if(_0xf8){
        if(_0xa3===0) _0xf8.classList.add('fc-brand-title');
        if(_0xf8.textContent!==_0xval)_0xf8.textContent=_0xval;
      }
    }
    if(_0x92!==114276){const _0x11=document.getElementById('aboutView');if(_0x11)_0x11.innerHTML='';}
    else { renderAboutSubInfo(); }
  };

  window.openAbout=function(){
    const _0x22=document.getElementById('aboutView');
    if(_0x22&&!document.getElementById('btnAboutBack')){
      const _0x33=document.createElement('div');_0x33.className='toolbar';
      _0x33.innerHTML='<button type="button" id="btnAboutBack" onclick="switchTab(\'areas\')">← Назад</button>';
      _0x22.insertBefore(_0x33,_0x22.firstChild);
    }
    _0x81();
  };
  const _0x44=new MutationObserver(()=>{
    const _0x55=document.getElementById('aboutView');
    if(_0x55&&!_0x55.classList.contains('hidden'))_0x81();
  });
  document.addEventListener('DOMContentLoaded',()=>{
    const _0x66=document.getElementById('aboutView');
    if(_0x66)_0x44.observe(_0x66,{childList:true,subtree:true,characterData:true});
  });
})([82, 106, 174, 154, 136, 45, 58, 183, 35, 30, 131, 156, 93, 56, 171, 55],[['PhzazdVJZP0KNw==', 'GBHZ3PZ4b6kQY/72'], ['PhzazdVOeOtX', 'GRfR1+94eakjNrmyUyLkJ0CcBWJf4vl8'], ['PhzazdVOeOtU', 'jv9lCHGh3AK26/AWjYFPkK4/p9mRXBbJL4IGP+iPWQA/TuBINe2debzjMnaioWRB37zlOE19Beg2UpU='], ['PhzazdVOeOtV', 'CBfb3M5qfqVGHrmoSSjoYWKPRkdCob1Y+MYyOeWEWPHW0Qa2rxMN729W34bMyDTWL95/OEF9C+kCUp7mX1Cq0U49pPqwUx369qKx'], ['PhzazdVeYvkf', 'HBHFwdN0auEScvilFXD2cR3dCDohv6s52c4lMayuFave7Dr+5x0fkzMCn5EsQA=='], ['PhzazdVRZOpX', 'j9NkOnGjLVjngmIWgoB1kZE+kdisXSPJI4KQ6V1gpG9vLYQYUY39FdaOYBvMzjTUL957OEB9COg3Up/mWVGTISpuyKjZDXhzBsIiV/cwVL2/kDV+AfiMW4bXIMdMcIRAfg6qicEtU7hHI/K33OAU8fKfCnkzvPHZpvrAJpSQY2FjLoDonEwC2GQD3GZsZZRyf9CFWCzdrbnHoRFX3Nsk7++sBaDQMnyspmKR9x4g1DEyXvG4wfy9aLTSHWbS0C1Rz4AlSTDUnXx3E8GELCLUND8TtfWBcw3g9jI7RvTxMsHKjigIdq3VOf5St6iJkAzmgZslaXa9sVDWEtKmGRHU4N6uDWgZPT6ptuoAfezo5JGePpvYql0oySOCkOlcXqRmbyqFJVGI/RAo'], ['PhzazdVRZOpU', 'j+FkOHGj3Tq30gB27OwU/f9eBdmRXS3IF3L/hwwwygA+T9dJAe2debvjP3apoWawjt9KyCEfnekLUpDmWFChISluwajU8e2YocMSVsIwVL+/kzV48Z3sCNWytMZ5cbaxL2HF5pFGPdwWRaDbjI50mGNuVRVh010p55J1JrtgBCsPbuWi8QVdrMsCy5YkANURMU51G0GdzTnGshBL3MIkye+H+w=='], ['PhzazdVOf+oqMLw=', 'j+ZkOXCY3Te25gB77dsU+A8+n9ivXSkj'], ['PhzazdVRZOoqO76t', 'j9xlDXGn3Ai30PAWh4B8kKk+kNisXSrJLnL4dsuuIfH+2QXU9w4=']]);
