(function(){
'use strict';
const $=id=>document.getElementById(id),KEY='brightdesk-database-v1';
let database=null,selectedTable=null,search='',sortBy='',direction='asc';
const service=()=>window.BrightdeskDatabaseService;
const databaseTypography = window.BrightdeskDatabaseTypography;
if (!databaseTypography) throw new Error('Brightdesk Database typography helper was not loaded.');
const status=message=>{$('database-status').textContent=message;};
// A locked database that waits for its password, and what was found when the saved one was damaged.
let waiting=null,damaged=null;
const care=()=>window.BrightdeskDatabaseCare;
function load(){
 const saved=localStorage.getItem(KEY);
 if(saved)try{const content=care().unpack(saved);if(content.locked)waiting=content;else{database=content.database;JSON.parse(saved);}}catch{recover(saved);}
 if(!database)database=service().createDatabase({name:'My database'});
 service().settle(database);selectedTable=database.tables[0].id;if(!waiting)save();
}
// The damaged text is put somewhere safe before anything is written over it.
function recover(text){
 let found=[];database=null;
 try{const mended=care().repair(care().unpack(text).database);database=mended.database;found=mended.found;}catch(error){console.error('The saved database could not be read.',error);}
 damaged={text,found,records:database?database.tables.reduce((sum,table)=>sum+table.rows.length,0):0};
 localStorage.removeItem(KEY);
 try{localStorage.setItem(KEY+'-damaged',text);}catch(error){console.error('The damaged copy could not be kept.',error);}
}
// What is written on this computer. With a password only the locked text is.
function stored(){
 if(waiting)return care().pack({locked:waiting.locked,uses:waiting.uses});
 if(!database.protection)return JSON.stringify(database);
 const answer=window.brightdesk.sealDatabase(database.protection,JSON.stringify(database));
 if(answer.problem)throw new Error(answer.problem);
 return care().pack({locked:answer.locked,uses:service().filesIn(database)});
}
function write(){if(waiting)return true;try{localStorage.setItem(KEY,stored());status('Saved on this device');return true;}catch(e){status('Could not save database: '+e.message);return false;}}
// The separate window has the AutoSave switch. Everywhere else changes are always saved.
function save(){return window.BrightdeskFrame?.isStarted()?window.BrightdeskFrame.changed():write();}
const ask=(title,value)=>window.BrightdeskFrame?.isStarted()?window.BrightdeskFrame.ask(title,value):Promise.resolve(prompt(title,value));
function current(){return database.tables.find(t=>t.id===selectedTable)||database.tables[0]||null;}
function apply(next){database=next;save();render();}
function makeControl(field,value,editing=false){
 if(field.formula){const answer=document.createElement('output');answer.textContent=value===null||value===undefined?'':window.BrightdeskDatabaseQuery?window.BrightdeskDatabaseQuery.textOf(database,field,value):service().display(database,field,value);answer.setAttribute('aria-label',field.name);answer.title=`${field.name} is worked out: ${field.formula}`;answer.className='database-answer';return answer;}
 if(field.type==='attachment'&&window.BrightdeskFrame?.isStarted()){const button=window.BrightdeskDatabaseFiles.control(field,value);button.setAttribute('aria-label',field.name);return button;}
 let el;if(field.type==='lookup'){el=document.createElement('select');const choices=service().choicesOf(database,field);el.append(new Option('Choose…',''),...choices.map(([id,name])=>new Option(name,id)));el.value=value??'';}
 else if(field.type==='memo'){el=document.createElement('textarea');el.rows=editing?1:3;el.value=value??'';}
 else if(field.type==='select'){el=document.createElement('select');const blank=document.createElement('option');blank.value='';blank.textContent='Choose…';el.append(blank);field.options.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;el.append(o);});el.value=value??'';}
 else if(field.type==='checkbox'){el=document.createElement('input');el.type='checkbox';el.checked=value===true;}
 else{el=document.createElement('input');el.type=field.type==='number'||field.type==='currency'?'number':field.type==='date'?'date':field.type==='email'?'email':field.type==='url'?'url':'text';if(el.type==='number')el.step='any';el.value=value??'';if(field.mask){el.placeholder=field.mask.replace(/[<>\\]/g,'').replace(/[09LA?aC&]/g,'_');el.title=`${field.name} looks like ${field.mask}`;el.addEventListener('input',event=>{if(event.inputType?.startsWith('delete')||el.selectionEnd!==el.value.length)return;el.value=window.BrightdeskDatabaseRules.typing(field.mask,el.value);});}}
 el.setAttribute('aria-label',field.name);if(field.required)el.required=true;if(editing)el.classList.add('database-cell-input');return el;
}
function render(){
 const main=document.querySelector('#database-wrap .database-main');
 window.BrightdeskDocumentText.paint(main,{...database,fontFamily:databaseTypography.getDatabaseFontFamily(database)});
 // The menus in the ribbon show the same font and size, in every language.
 window.BrightdeskDocumentText.showChoice(document.querySelector('#toolbar select[data-font-menu="font"]'),databaseTypography.getDatabaseFontFamily(database));
 window.BrightdeskDocumentText.showChoice(document.querySelector('#toolbar select[data-font-menu="size"]'),database.fontSize);
 window.BrightdeskDocumentText.showChoice($('database-font-size'),database.fontSize);
 const fontSelect=$('database-font-family');
 if(fontSelect)databaseTypography.showFont(fontSelect,database.fontFamily);
 const table=current(),side=$('database-table-list');side.innerHTML='';
 database.tables.forEach(t=>{const b=document.createElement('button');b.type='button';b.className='database-table-item'+(t.id===selectedTable?' active':'');b.textContent=t.name;b.onclick=()=>{selectedTable=t.id;search='';$('database-search').value='';sortBy='';render();};side.append(b);});
 $('database-name').textContent=database.name;$('database-heading')?.replaceChildren();
 if(!table){$('database-grid-wrap').textContent='Create a table to get started.';return;}
 $('database-table-summary').textContent=table.rows.length+' records · '+table.fields.length+' fields';
 const sort=$('database-sort'),old=sort.value;sort.innerHTML='';const none=document.createElement('option');none.value='';none.textContent='Default order';sort.append(none);table.fields.filter(f=>!f.system).forEach(f=>{const o=document.createElement('option');o.value=f.id;o.textContent=f.name;sort.append(o);});sort.value=table.fields.some(f=>f.id===old)?old:'';
 const fieldsList=$('database-fields-list');fieldsList.innerHTML='';table.fields.forEach(f=>{const row=document.createElement('div');row.className='database-field-row';const name=document.createElement('span');name.textContent=f.name;const meta=document.createElement('small');meta.textContent=f.system?'System ID':f.formula?'Calculated: '+f.formula:f.type+(f.required?' · Required':'');row.append(name,meta);if(!f.system){const del=document.createElement('button');del.type='button';del.textContent='Remove';del.className='database-remove';del.onclick=()=>{if(confirm('Remove the '+f.name+' field and its values from every record?')){try{apply(service().deleteField(database,table.id,f.id));}catch(e){status(e.message);}}};row.append(del);}fieldsList.append(row);});
 const recordFields=$('database-record-fields');recordFields.innerHTML='';table.fields.filter(f=>!f.system).forEach(f=>{const label=document.createElement('label');label.className='database-input-label';const title=document.createElement('span');title.textContent=f.name+(f.required?' *':'');const input=makeControl(f,null);input.dataset.fieldId=f.id;label.append(title,input);recordFields.append(label);});
 const wrap=$('database-grid-wrap');wrap.innerHTML='';const results=service().queryRecords(database,table.id,{search,sortBy:sortBy||sort.value,direction});
 if(!table.fields.length){wrap.textContent='Add a field to start building your table.';return;}
 const scroller=document.createElement('div');scroller.className='database-table-scroll';const grid=document.createElement('table');grid.className='database-data-grid';const thead=document.createElement('thead'),hr=document.createElement('tr');
 table.fields.forEach(f=>{const th=document.createElement('th');th.textContent=f.name;hr.append(th);});const actionHead=document.createElement('th');actionHead.textContent='Actions';hr.append(actionHead);thead.append(hr);grid.append(thead);
 const body=document.createElement('tbody');results.forEach(record=>{const tr=document.createElement('tr');table.fields.forEach(f=>{const td=document.createElement('td');if(f.system){td.textContent=record.id;}else{const input=makeControl(f,record.values[f.id],true);input.addEventListener('change',()=>{try{apply(service().updateRecord(database,table.id,record.id,{[f.id]:f.type==='checkbox'?input.checked:input.value}));}catch(e){status(e.message);render();}});td.append(input);if(record.problems?.[f.id]){input.textContent='Cannot be worked out';input.title=record.problems[f.id];input.classList.add('is-problem');}}tr.append(td);});const action=document.createElement('td');const del=document.createElement('button');del.type='button';del.className='database-remove';del.textContent='Delete';del.onclick=()=>{if(!confirm('Delete this record?'))return;try{apply(service().deleteRecord(database,table.id,record.id));}catch(e){status(e.message);}};action.append(del);tr.append(action);body.append(tr);});
 if(!results.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=table.fields.length+1;td.className='database-empty';td.textContent=search?'No matching records.':'No records yet. Add your first record below.';tr.append(td);body.append(tr);}
 grid.append(body);scroller.append(grid);wrap.append(scroller);
 if(window.BrightdeskFrame?.isStarted())window.BrightdeskProductWindow.arrange();
}
$('database-new-table').addEventListener('submit',e=>{e.preventDefault();try{const name=$('database-new-table-name').value;const next=service().addTable(database,{name});database=next;selectedTable=database.tables[database.tables.length-1].id;$('database-new-table').reset();save();render();}catch(err){status(err.message);}});
$('database-new-field').addEventListener('submit',e=>{e.preventDefault();const table=current();if(!table)return;try{const type=$('database-field-type').value,opts=$('database-field-options').value.split(',').map(v=>v.trim()).filter(Boolean);apply(service().addField(database,table.id,{name:$('database-field-name').value,type,required:$('database-field-required').checked,options:opts}));$('database-new-field').reset();$('database-field-options').hidden=true;}catch(err){status(err.message);}});
$('database-field-type').addEventListener('change',e=>{$('database-field-options').hidden=e.target.value!=='select';});
$('database-new-record').addEventListener('submit',e=>{e.preventDefault();const table=current();if(!table)return;try{const values={};$('database-record-fields').querySelectorAll('[data-field-id]').forEach(el=>{values[el.dataset.fieldId]=el.type==='checkbox'?el.checked:el.value;});apply(service().addRecord(database,table.id,values));$('database-new-record').reset();}catch(err){status(err.message);}});
$('database-search').addEventListener('input',e=>{search=e.target.value;render();});
$('database-sort').addEventListener('change',e=>{sortBy=e.target.value;render();});
$('database-rename-table').addEventListener('click',async()=>{const table=current();if(!table)return;const name=await ask('Table name',table.name);if(name===null)return;try{apply(service().renameTable(database,table.id,name));}catch(e){status(e.message);}});
$('database-delete-table').addEventListener('click',()=>{const table=current();if(!table)return;if(!confirm('Delete the '+table.name+' table and all its records?'))return;try{database=service().deleteTable(database,table.id);selectedTable=database.tables[0].id;save();render();}catch(e){status(e.message);}});
$('database-export').addEventListener('click',()=>{const table=current();if(!table)return;const blob=new Blob([service().toCSV(database,table.id)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=table.name.replace(/[^a-z0-9_-]+/gi,'-').toLowerCase()+'.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);status('CSV export prepared.');});
function setupDatabaseFontSelector(){
 window.BrightdeskDocumentText.setupSizeMenu($('database-font-size'),10,size=>{
  if(!database)return;
  database={...database,fontSize:size};
  save();
  render();
 });
 const select=$('database-font-family');
 if(!select)return;
 databaseTypography.FONT_FAMILIES.forEach(family=>{
  const option=document.createElement('option');
  option.value=family;
  option.textContent=['Aptos','Aptos Display','Aptos Mono','Aptos Narrow','Aptos Serif'].includes(family)
   ? family+' (local system only)'
   : family;
  select.append(option);
 });
 select.addEventListener('change',()=>{
  if(!database)return;
  database=databaseTypography.setDatabaseFontFamily(database,select.value);
  save();
  render();
 });
}
// The browser keeps about five million signs for this product. A little is left for settings and recent work.
const ROOM=4_800_000;
function fits(next){let used=0;/* The damaged copy gives way when its room is needed. */for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key!==KEY)used+=key.length+localStorage.getItem(key).length;}return used+JSON.stringify(next).length<=ROOM;}
// Puts a changed database on show, with one of its tables open and nothing searched for.
function replace(next,tableId){if(tableId!==current().id){search='';$('database-search').value='';sortBy='';}selectedTable=tableId;apply(next);}
// Another database takes the place of this one.
function arrived(next){waiting=null;database=service().settle(next);search='';$('database-search').value='';sortBy='';selectedTable=database.tables[0].id;render();}
window.BrightdeskDatabaseUI={stored,arrived,waiting:()=>waiting,damage:()=>{const found=damaged;damaged=null;return found;},
 hide:()=>{waiting=care().unpack(stored());database=service().createDatabase({name:'Locked'});selectedTable=database.tables[0].id;render();},render,write,current,makeControl,fits,replace,database:()=>database,
 change:action=>{try{apply(action(service(),database,current().id));return true;}catch(e){render();status(e.message);return false;}},
 sort:(id,order)=>{sortBy=id;direction=order;render();$('database-sort').value=id;},
 shown:()=>service().queryRecords(database,current().id,{search,sortBy:sortBy||$('database-sort').value,direction}),read:()=>JSON.stringify(database),restore:text=>{database=service().settle(JSON.parse(text));if(!current())selectedTable=null;selectedTable=current().id;render();}};
setupDatabaseFontSelector();
load();
})();
