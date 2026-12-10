(() => {
  'use strict';
  const LQ=window.LQ;
  function el(tag,attrs = {},...children) {
    const node=document.createElement(tag);
    for (const [key,value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2),event => {Promise.resolve().then(() => value(event)).catch(e => toast(e.message,'bad'));});
      } else if (key==='class') node.className=value;
      else node.setAttribute(key,value===true?'':String(value));
    }
    node.append(...children.flat(Infinity).filter(x => x!=null && x!==false));
    return node;
  }
  function toast(message,type='') {
    const list=document.getElementById('notices'), item=el('div',{class:'toast '+type},message);
    list.append(item);window.setTimeout(() => item.remove(),5500);
  }
  function button(text,action,style='') {
    const node=el('button',{type:'button',class:'btn '+style},text);
    node.addEventListener('click',async () => {
      if (node.disabled) return;
      node.disabled=true;
      try {await action();} catch(error){toast(error.message,'bad');} finally {node.disabled=false;}
    });
    return node;
  }
  const field=(title,control) => el('label',{class:'field'},el('span',{},title),control);
  const input=(name,attrs={}) => el('input',{name,...attrs});
  function select(name,rows,value) {
    const node=el('select',{name},rows.map(([id,label]) => el('option',{value:id},label)));
    if (value!==undefined) node.value=String(value);
    return node;
  }
  function form(label,handler,...fields) {
    const submit=el('button',{type:'submit',class:'btn primary'},label),status=el('p',{class:'hint',role:'status'});
    const node=el('form',{class:'stack'},fields,el('div',{class:'form-actions'},submit),status);
    node.addEventListener('submit',async event => {
      event.preventDefault();if (submit.disabled) return;
      submit.disabled=true;status.textContent='';
      try {await handler(Object.fromEntries(new FormData(node)),node);}
      catch(error){status.className='error';status.textContent=error.message;}
      finally {submit.disabled=false;}
    });
    return node;
  }
  function table(head,rows,empty='Chưa có dữ liệu.') {
    if (!rows.length) return el('p',{class:'empty'},empty);
    return el('div',{class:'table-wrap',tabindex:0,role:'region','aria-label':'Bảng '+head[0]},el('table',{},el('thead',{},el('tr',{},head.map(h => el('th',{scope:'col'},h)))),
      el('tbody',{},rows.map(row => el('tr',{},row.map(cell => el('td',{},cell ?? '—')))))));
  }
  const card=(title,...children) => el('section',{class:'card stack'},title && el('h2',{},title),children);
  const metric=(title,value) => el('div',{class:'card metric'},el('span',{class:'muted'},title),el('strong',{},String(value)));
  const empty=text => el('p',{class:'empty'},text);
  function modal(title,content) {
    const dlg=el('dialog',{},el('div',{class:'stack'},el('div',{class:'row push'},el('h2',{},title),button('Đóng',() => dlg.close())),content));
    document.body.append(dlg);dlg.addEventListener('close',() => dlg.remove(),{once:true});dlg.showModal();return dlg;
  }
  function confirm(message) {return window.confirm(message);}
  function showError(root,error) {root.replaceChildren(el('p',{class:'error',role:'alert'},error.message || String(error)));}
  const score=n => Number.isFinite(n)?Number(n).toLocaleString('vi-VN',{maximumFractionDigits:2}):'—';
  const date=n => n ? new Date(n).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}) : '—';
  const grade=user => Number(/^(?:lớp\s*)?(10|11|12)(?!\d)/i.exec(String(user.className || user.name || '').trim())?.[1] || 12);
  LQ.ui={el,toast,button,field,input,select,form,table,card,metric,empty,modal,confirm,showError,score,date,grade};
})();
