(() => {
  'use strict';
  const LQ = window.LQ = window.LQ || {};
  LQ.api = async function api(action,data = {}) {
    const response = await fetch('/api',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,data})});
    const result = await response.json();
    if (!response.ok) {
      if (response.status===401 && !['login','me'].includes(action)) window.dispatchEvent(new Event('lq-session-ended'));
      throw Object.assign(Error(result.error || 'Yêu cầu không thành công.'),{status:response.status,code:result.code});
    }
    return result;
  };
})();
