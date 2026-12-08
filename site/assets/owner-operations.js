(() => {
  'use strict';
  const week=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const extras={suv:'SUV / crossover supplement',large:'Large vehicle supplement',carpet:'Carpet-mat shampoo',rubber:'Rubber mats with Silver',scent:'Fresh Scent',soil:'Heavy soil starting price',dealerMini:'Dealer Mini',dealerFull:'Dealer Full'};
  function el(tag,text,attrs={}) {
    const node=document.createElement(tag);
    if(text!==null) node.textContent=text;
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  }
  function field(parent,title,type,value,attrs={}) {
    const label=el('label',title), input=el('input',null,{type,...attrs});
    input.value=value??''; label.append(input); parent.append(label); return input;
  }
  function moneyField(parent,title,cents,optional=false) {
    return field(parent,title,'number',cents==null?'':(cents/100).toFixed(2),{min:'0',max:'1000000',step:'0.01',inputmode:'decimal',...(optional?{}:{required:''})});
  }
  function toggle(parent,label,checked) {
    const node=el('label',null,{class:'op-toggle'}), check=el('input',null,{type:'checkbox'});check.checked=checked;
    node.append(check,document.createTextNode(label));parent.append(node);return check;
  }
  function group(form,title,expanded=false) {
    const details=el('details',null,{class:'op-group'});details.open=expanded;
    const body=el('div',null,{class:'op-fields'});
    details.append(el('summary',title),body);form.append(details);return body;
  }
  function saveAction(form,title,action) {
    const bar=el('div',null,{class:'op-save'}), status=el('p','',{role:'status'}), button=el('button',title,{type:'submit',class:'button button-primary'});
    bar.append(button,status);form.append(bar);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(button.disabled)return;
      button.disabled=true;status.textContent='Saving…';
      try{status.textContent=await action();}catch(error){status.textContent=error.message;}
      finally{button.disabled=false;}
    });
    form.addEventListener('invalid',event=>{const details=event.target.closest('details');if(details)details.open=true;},true);
  }
  const cents=input=>Math.round(Number(input.value)*100);
  const row=parent=>{const n=el('div',null,{class:'op-row'});parent.append(n);return n;};
  function stamp(date){return new Date(date).toLocaleString('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'});}
  async function business(root,api) {
    const [saved,team]=await Promise.all([api('/api/admin/business'),api('/api/admin/staff')]);
    let revision=saved.revision;
    const config=saved.config,form=el('form',null,{class:'op-form'}), edits=[];
    root.replaceChildren(el('h2','Business info'),el('p','One save updates the website and request form.'),form);
    const hours=group(form,'Hours & holiday closures',true);
    // A plain-language summary makes a mistaken day obvious before saving.
    const hoursSummary=el('p','',{class:'op-hint',role:'status','aria-live':'polite'});hours.append(hoursSummary);
    const dayToggles=[];
    const summarizeHours=()=>{const closed=week.filter((_,d)=>!dayToggles[d]?.checked);
      hoursSummary.textContent='Customers will see: '+(closed.length===7?'closed every day.':closed.length?'closed on '+closed.join(', ')+'.':'open every day.');};
    week.forEach((day,i)=>{
      const dayRow=row(hours);dayRow.append(el('strong',day));
      const open=toggle(dayRow,'Open',!!config.hours[i]);dayToggles[i]=open;
      const start=field(dayRow,'Opens','time',config.hours[i]?.open,{required:''});
      const end=field(dayRow,'Closes','time',config.hours[i]?.close,{required:''});
      const availability=()=>{start.disabled=end.disabled=!open.checked;};
      open.onchange=()=>{availability();summarizeHours();};availability();
      edits.push(()=>{config.hours[i]=open.checked?{open:start.value,close:end.value}:null;});
    });
    summarizeHours();
    const holidayList=el('ul',null,{class:'op-list'});hours.append(holidayList);
    const date=field(hours,'Holiday closure','date',''), add=el('button','Add closure',{type:'button',class:'button button-secondary'});hours.append(add);
    function showHolidays(){
      holidayList.replaceChildren(...config.holidays.map(day=>{
        const li=el('li',day+' '),button=el('button','Remove',{type:'button','aria-label':'Remove closure '+day});
        button.onclick=()=>{config.holidays=config.holidays.filter(d=>d!==day);showHolidays();};li.append(button);return li;
      }));
    }
    add.onclick=()=>{if(!date.value){date.focus();return;} if(!config.holidays.includes(date.value))config.holidays.push(date.value);date.value='';showHolidays();};showHolidays();
    const services=group(form,'Services & prices');
    for(const [name,service] of Object.entries(config.services)){
      const serviceRow=row(services);serviceRow.append(el('strong',name));
      const enabled=toggle(serviceRow,'Available',service.enabled);
      const specialty=saved.specialtyNames.includes(name);
      const quoteOnly=specialty && service.price===null;
      const inquiry=quoteOnly || ['Monthly passes','Not sure yet','Dealer / fleet care'].includes(name);
      const price=inquiry?null:moneyField(serviceRow,specialty?'Starting price ($)':'Price ($)',service.price);
      if(quoteOnly)serviceRow.append(el('span','Quote required'));
      if(price&&service.price===null)price.placeholder='By quote';
      edits.push(()=>{service.enabled=enabled.checked;if(price)service.price=price.value===''?null:cents(price);});
    }
    const fees=group(form,'Add-ons, vehicle sizes & dealer rates');
    for(const [key,value] of Object.entries(config.extras)){
      const input=moneyField(fees,extras[key]||key,value);edits.push(()=>{config.extras[key]=cents(input);});
    }
    const offers=group(form,'Offers');
    for(const [code,offer] of Object.entries(config.offers)){
      const offerRow=row(offers);offerRow.append(el('strong',code));
      const enabled=toggle(offerRow,'Active',offer.enabled);
      const percent=field(offerRow,'Discount (%)','number',offer.percent,{min:'0',max:'100',step:'1',required:'',inputmode:'numeric'});
      edits.push(()=>{offer.enabled=enabled.checked;offer.percent=Number(percent.value);});
    }
    const history=el('details',null,{class:'op-group'}), log=el('ol',null,{class:'op-list'});
    history.append(el('summary','Change history'),log);
    const logItem=(record)=>el('li','Revision '+record.revision+' · '+stamp(record.changedAt)+' · '+record.changedBy);
    let emptyLog;
    if(saved.history.length) log.append(...saved.history.map(logItem));else{emptyLog=el('li','No dashboard changes yet.');log.append(emptyLog);}
    saveAction(form,'Save business info',async()=>{
      edits.forEach(fn=>fn());
      const result=await api('/api/admin/business',{method:'PUT',json:{revision,config}});
      revision=result.revision;emptyLog?.remove();log.prepend(logItem(result));return 'Saved to the website and request form.';
    });
    root.append(history); staffControls(root,team.staff,api);
  }
  function staffControls(root,team,api){
    const box=el('details',null,{class:'op-group'}),form=el('form',null,{class:'op-fields'}),list=el('ul',null,{class:'op-list'});
    box.append(el('summary','Staff access'),list,form);root.append(box);
    const email=field(form,'ChatGPT sign-in email','email','',{required:'',autocomplete:'off'});
    const label=el('label','Role'),role=el('select',null);
    role.append(el('option','Manager',{value:'manager'}),el('option','Attendant',{value:'attendant'}));label.append(role);form.append(label);
    function show(){list.replaceChildren(...team.map(person=>{
      const li=el('li',person.email+' · '+person.role+' '),button=el('button','Remove access',{type:'button'});
      button.onclick=async()=>{if(!window.confirm('Remove access for '+person.email+'?'))return;button.disabled=true;
        try{await api('/api/admin/staff',{method:'DELETE',json:{email:person.email}});team=team.filter(p=>p.email!==person.email);show();}
        catch(e){li.append(el('span',e.message,{role:'alert'}));button.disabled=false;}};
      li.append(button);return li;
    }));if(!team.length)list.append(el('li','No staff accounts added.'));}
    saveAction(form,'Save access',async()=>{await api('/api/admin/staff',{method:'PUT',json:{email:email.value.trim(),role:role.value}});team=(await api('/api/admin/staff')).staff;show();email.value='';return 'Staff access saved.';});show();
  }
  async function closing(root,api,selected=''){
    const token=Symbol();root._loading=token;
    const response=await api('/api/admin/close'+(selected?'?day='+encodeURIComponent(selected):''));
    if(root._loading!==token)return;
    let revision=response.entry?.revision||0;
    const entry=response.entry||{},form=el('form',null,{class:'op-form'}),values=el('div',null,{class:'op-fields op-grid'});
    const dayWrap=el('div',null,{class:'op-fields'}),date=field(dayWrap,'Business date (Chicago)','date',response.day,{required:''});
    const note=el('p',revision?'Saved entry · edit below.':'No entry for this date.');
    let dirty=false;
    date.onchange=async()=>{if(!date.value||dirty&&!confirm('Discard unsaved changes for this date?')){date.value=response.day;return;}
      try{await closing(root,api,date.value);}catch(e){note.textContent=e.message;date.value=response.day;}};
    root.replaceChildren(el('h2','End of day'),dayWrap,note,form);form.append(values);
    const gross=moneyField(values,'Gross sales ($)',entry.gross);
    const payments=field(values,'Payments','number',entry.payments,{required:'',min:'0',max:'100000',step:'1',inputmode:'numeric'});
    const cash=moneyField(values,'Cash sales ($)',entry.cash),card=moneyField(values,'Card sales ($)',entry.card),tips=moneyField(values,'Card tips ($)',entry.tips,true);
    form.append(el('p','Enter sales before tips. Card sales fill from gross minus cash.'));
    let manualCard=false;card.oninput=()=>{manualCard=card.value!=='';};
    const derive=()=>{if(!manualCard)card.value=gross.value!==''&&cash.value!==''&&cents(gross)>=cents(cash)?((cents(gross)-cents(cash))/100).toFixed(2):'';};
    cash.oninput=derive;gross.oninput=derive;
    const counts=group(form,'Cars by package',true), inputs={};
    for(const name of response.packageNames) inputs[name]=field(counts,name,'number',entry.packages?.[name]||'',{min:'0',max:'100000',step:'1',inputmode:'numeric',placeholder:'0'});
    form.addEventListener('input',()=>{dirty=true;});
    saveAction(form,'Save daily totals',async()=>{
      const data={day:response.day,revision,gross:cents(gross),cash:cents(cash),card:cents(card),tips:cents(tips),payments:Number(payments.value),
        packages:Object.fromEntries(Object.entries(inputs).filter(([,input])=>input.value!=='').map(([name,input])=>[name,Number(input.value)]))};
      const saved=await api('/api/admin/close?day='+response.day,{method:'PUT',json:data});
      revision=saved.revision;dirty=false;note.textContent='Saved entry · edit below.';return 'Daily totals saved.';
    });
  }
  window.ownerOperations={async open(name,{api}){
    const root=document.getElementById('v2-'+name);if(!root||root.dataset.started)return;
    root.dataset.started='yes';root.textContent='Loading…';
    try{if(name==='business')await business(root,api);else if(name==='close')await closing(root,api);}
    catch(e){root.replaceChildren(el('p',e.message,{role:'alert'}));const retry=el('button','Try again',{type:'button'});root.append(retry);retry.onclick=()=>{delete root.dataset.started;window.ownerOperations.open(name,{api});};}
  }};
})();
