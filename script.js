const APP_VERSION='1.9.2';
const $=id=>document.getElementById(id);
$('appVersion').textContent='Versão '+APP_VERSION;
$('footerVersion').textContent='Ordens sem acesso · v'+APP_VERSION;
let allRows=[],filteredRows=[],visibleRows=[];
function norm(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()}
function findKey(row,choices){const keys=Object.keys(row);for(const c of choices){const k=keys.find(x=>norm(x)===norm(c));if(k)return k}return null}
function cleanSection(s){return String(s||'').replace(/\r/g,' ').replace(/[\t ]+/g,' ').replace(/\s*[-=]{5,}\s*/g,' ').replace(/\s{2,}/g,' ').trim().replace(/^[：:>\-=\s]+|[：:>\-=\s]+$/g,'')}
function extractSection(message,start,ends){
 const text=String(message??'').replace(/\r\n?/g,'\n');
 const reStart=new RegExp(start+'\\s*:', 'i');
 const m=reStart.exec(text);if(!m)return '';
 const from=m.index+m[0].length;const rest=text.slice(from);let stop=rest.length;
 for(const end of ends){const re=new RegExp(end, 'i');const hit=re.exec(rest);if(hit&&hit.index<stop)stop=hit.index;}
 return cleanSection(rest.slice(0,stop));
}
function parseMessage(message){
 const relato=extractSection(message,'RELATO\\s+DO\\s+CLIENTE',['STATUS\\s+DO\\s+FINANCEIRO','STATUS\\s+DO\\s+ACESSO','SINAL\\s+DA\\s+FIBRA','A[CÇ][ÕO]ES\\s+TOMADAS?','RESULTADO\\s+FINAL']);
 const sinal=extractSection(message,'SINAL\\s+DA\\s+FIBRA',['CLIENTE\\s+DOCUMENTADO\\s+NA\\s+CAIXA','QUAL\\s+O\\s+MELHOR\\s+SINAL','STATUS\\s+DA\\s+CAIXA','EXTRATO\\s+DE\\s+CONEXÕES','ACS\\s+CONFIGURADO','A[CÇ][ÕO]ES\\s+TOMADAS?','RESULTADO\\s+FINAL']);
 const acoes=extractSection(message,'A[CÇ][ÕO]ES\\s+TOMADAS?',['RESULTADO\\s+FINAL\\s*/?\\s*ENCAMINHAMENTO','RESULTADO\\s+FINAL']);
 return {Relato:relato,Sinal:sinal,Acoes:acoes};
}
function getCaixa(sinal){const m=String(sinal||'').match(/(?:^|\n|\s)CAIXA\s*:\s*([^\n]+)/i);return m?m[1].trim():'Não identificada';}
function getOnuStatus(message){const s=extractSection(message,'SINAL\\s+DA\\s+FIBRA',['CLIENTE\\s+DOCUMENTADO\\s+NA\\s+CAIXA','AÇÕES\\s+TOMADAS','RESULTADO\\s+FINAL']);const match=s.match(/(?:^|\s)STATUS\s*:\s*([^\n\r]+)/i);if(!match)return 'Não identificado';const v=norm(match[1]).replace(/[\s_]/g,'-');if(/\bon-?line\b|\bonline\b/.test(v))return 'Online';if(/\boff-?line\b|\boffline\b/.test(v))return 'Offline';return match[1].trim();}
function toIsoDate(value){
 const raw=String(value??'').trim();
 if(!raw)return '';
 const brMatch=raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s|$)/);
 if(brMatch){
  const day=brMatch[1].padStart(2,'0');
  const month=brMatch[2].padStart(2,'0');
  let year=brMatch[3];
  if(year.length===2)year=(Number(year)>=70?'19':'20')+year;
  return `${year}-${month}-${day}`;
 }
 const isoMatch=raw.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:\s|T|$)/);
 if(isoMatch){
  return `${isoMatch[1]}-${isoMatch[2].padStart(2,'0')}-${isoMatch[3].padStart(2,'0')}`;
 }
 return '';
}
function csvCell(v){let s=String(v??'').replace(/[\r\n\t]+/g,' ').replace(/\s{2,}/g,' ').trim();return '"'+s.replace(/"/g,'""')+'"'}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function render(){
 const q=norm($('search').value);
 const f={conexao:$('fConexao').value,onu:$('fOnu').value,abertura:$('fAbertura').value,cidade:norm($('fCidade').value),caixa:norm($('fCaixa').value)};
 const rows=allRows.filter(r=>{
  const checks=(!f.conexao||norm(r['Status conexão'])===norm(f.conexao))&&(!f.onu||r.Onu===f.onu)&&(!f.abertura||r.AberturaIso===f.abertura)&&(!f.cidade||norm(r.Cidade).includes(f.cidade))&&(!f.caixa||norm(r.Caixa).includes(f.caixa));
  const search=!q||[r.Cidade,r.Login,r.Colaborador,r.Relato,r.Sinal,r.Acoes,r.Caixa,r.Abertura].some(v=>norm(v).includes(q));
  return checks&&search;
 });
 visibleRows=rows;$('shown').textContent=`Exibindo ${rows.length} de ${allRows.length} chamados`;$('matches').textContent=rows.length;$('export').disabled=!rows.length;
 const body=$('tbody');if(!rows.length){body.innerHTML='<tr><td colspan="7" class="empty">Nenhum chamado corresponde aos filtros.</td></tr>';return}
 body.innerHTML=rows.map(r=>`<tr><td class="muted">${esc(r.Abertura)}</td><td>${esc(r.Cidade)}</td><td class="muted">${esc(r.Colaborador)}</td><td class="muted">${esc(r.Login)}</td><td class="sectioncell"><div class="sectiontext">${esc(r.Relato)}</div></td><td class="sectioncell"><div class="sectiontext">${esc(r.Sinal)}</div></td><td class="sectioncell"><div class="sectiontext">${esc(r.Acoes)}</div></td></tr>`).join('');
}
function setupFilters(){['fConexao','fOnu','fAbertura','fCidade','fCaixa'].forEach(id=>$(id).disabled=false);}

function processRows(matrix){
 if(!matrix.length)throw Error('A planilha está vazia.');
 // Aceita tanto planilhas com cabeçalho quanto sem cabeçalho.
 const first=(matrix[0]||[]).map(v=>String(v??'').trim());
 const headerNorm=first.map(norm);
 const hasHeader=headerNorm.some(v=>['abertura','status','cidade','colaborador','login','mensagem','mensagens','status conexao','status de conexao'].includes(v));
 let rows=hasHeader?matrix.slice(1):matrix;
 let idx;
 if(hasHeader){
   const find=(names)=>{for(const n of names){const i=headerNorm.indexOf(norm(n));if(i>=0)return i;}return -1};
   idx={Abertura:find(['Abertura']),Cliente:find(['Cliente']),Cidade:find(['Cidade']),Colaborador:find(['Colaborador']),Conexao:find(['Status conexão','Status de conexão']),Mensagem:find(['Mensagem','Mensagens']),Login:find(['Login'])};
   if(idx.Conexao<0||idx.Mensagem<0)throw Error('Não localizei as colunas nas posições esperadas. Confira se a coluna Status conexão e Mensagem existem.');
 } else if(first.length>=8){
   // Exportação original do sistema: Abertura, Status, Cliente, Cidade, Colaborador, Status conexão, Mensagem, Login.
   idx={Abertura:0,Cliente:2,Cidade:3,Colaborador:4,Conexao:5,Mensagem:6,Login:7};
 } else {
   // Layout informado: Abertura, Status, Cidade, Colaborador, Status conexão, Mensagem, Login.
   idx={Abertura:0,Cidade:2,Colaborador:3,Conexao:4,Mensagem:5,Login:6};
 }
 const val=(row,i)=>i>=0?String(row[i]??''):'';
 allRows=rows.filter(row=>row.some(v=>String(v??'').trim()!=='')).map(row=>{
   const o={Abertura:val(row,idx.Abertura),Cidade:val(row,idx.Cidade),Colaborador:val(row,idx.Colaborador), 'Status conexão':val(row,idx.Conexao),Mensagem:val(row,idx.Mensagem),Login:val(row,idx.Login)};
   const parts=parseMessage(o.Mensagem);o.Relato=parts.Relato;o.Sinal=parts.Sinal;o.Acoes=parts.Acoes;o.AberturaIso=toIsoDate(o.Abertura);return o;
 });
 allRows.forEach(r=>{r.Onu=getOnuStatus(r.Mensagem);r.Caixa=getCaixa(r.Sinal);});
 const connected=allRows.filter(r=>norm(r['Status conexão'])==='sim');
 $('total').textContent=allRows.length;$('sim').textContent=connected.length;$('search').disabled=false;setupFilters();render();
}
function parseCSV(text){const rows=[];let row=[],field='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(quoted){if(c==='"'&&n==='"'){field+='"';i++;}else if(c==='"'){quoted=false;}else{field+=c;}}else if(c==='"'){quoted=true;}else if(c===';'){row.push(field);field='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&n==='\n')i++;row.push(field);field='';if(row.some(v=>String(v).trim()!==''))rows.push(row);row=[];}else{field+=c;}}row.push(field);if(row.some(v=>String(v).trim()!==''))rows.push(row);return rows;}
async function loadFile(file){try{if(!window.XLSX)throw Error('A biblioteca de leitura não carregou. Verifique a conexão com a internet e atualize a página.');let matrix;if(file.name.toLowerCase().endsWith('.csv')){const text=await file.text();matrix=parseCSV(text.replace(/^\uFEFF/,''));}else{const data=await file.arrayBuffer();const wb=XLSX.read(data,{type:'array',raw:false,cellDates:false});const ws=wb.Sheets[wb.SheetNames[0]];matrix=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false,blankrows:false});}processRows(matrix)}catch(e){alert('Não foi possível ler a planilha: '+e.message)}}
$('file').addEventListener('change',e=>{if(e.target.files[0])loadFile(e.target.files[0]);e.target.value=''});const drop=$('drop');drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag')});drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');if(e.dataTransfer.files[0])loadFile(e.dataTransfer.files[0])});$('search').addEventListener('input',render);['fConexao','fOnu','fAbertura'].forEach(id=>$(id).addEventListener('change',render));['fCidade','fCaixa'].forEach(id=>$(id).addEventListener('input',render));$('clearFilters').addEventListener('click',()=>{['fConexao','fOnu','fAbertura','fCidade','fCaixa'].forEach(id=>$(id).value='');$('search').value='';render()});
$('export').addEventListener('click',()=>{if(!visibleRows.length)return;const lines=[['Abertura','Cidade','Colaborador','Login','Relato do cliente','Sinal da fibra','Ações tomadas'].map(csvCell).join(';'),...visibleRows.map(r=>[r.Abertura,r.Cidade,r.Colaborador,r.Login,r.Relato,r.Sinal,r.Acoes].map(csvCell).join(';'))];const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ordens_sem_acesso_filtradas.csv';a.click();URL.revokeObjectURL(url)});
