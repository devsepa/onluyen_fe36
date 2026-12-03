import {chooseSyncConflicts} from './sync-review.mjs';
import {bankQuestionKey} from './bank-merge.mjs';
import {practiceSubjects,subjectKey} from './subjects.mjs?v=2026.11.16.26';
import {readyForPractice} from './ai.mjs?v=2026.11.16.26';
import {mergeQuestionBanks} from './bank-merge.mjs?v=2026.11.16.26';
import {createCompleteBackup,readCompleteBackup} from './library-backup.mjs?v=2026.11.16.26';
import {createLibrarySync} from './library-sync.mjs?v=2026.11.16.26';
import {askConfirm} from './confirm-dialog.mjs?v=2026.11.16.26';
import {questionContent} from './library-data.mjs?v=2026.11.16.26';
import {createBankRecoveryStore,deleteQuestionsSafely,recoverableQuestions} from './bank-recovery.mjs?v=2026.11.16.26';
function add(parent,tag,text,className){const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(className)element.className=className;parent.append(element);return element}
function button(parent,text,fn,className='secondary'){const element=add(parent,'button',text,className);element.type='button';element.onclick=fn;return element}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
export function setupLibraryManager({base,getBank,setBank,getGeneration,getToken,getBlob,getDetails,media,canChange,onPractice,getRecoveryQuestions=()=>[],getSharedRecovery,storage=localStorage}={}){
 const root=document.getElementById('library'),panel=document.createElement('section');panel.className='card library-manager';panel.setAttribute('aria-label','Quản lý môn và đồng bộ riêng tư');root.querySelector('.section-heading').before(panel);
 const heading=add(panel,'div',undefined,'library-manager-heading');add(heading,'h2','Môn học của bạn');const toolbar=add(heading,'div',undefined,'row');const exportAll=button(toolbar,'↓ Sao lưu trọn bộ',()=>exportQuestions(getBank(),'thu-vien'));
 const restore=button(toolbar,'↑ Khôi phục sao lưu',()=>document.getElementById('bankFile').click());
 const recoveryStore=createBankRecoveryStore();
 const recover=button(toolbar,'↶ Khôi phục câu đã xóa',()=>showRecovery());recover.id='recoverDeletedBank';
 const backupHelp=add(panel,'p','Bản ZIP chứa câu hỏi, đáp án, giải thích và ảnh gốc. Khôi phục được cả khi nguồn cũ không còn truy cập được.','muted');
 const syncPanel=add(panel,'div',undefined,'library-sync-panel'),identity=add(syncPanel,'strong','Thư viện riêng tư'),syncText=add(syncPanel,'p','Đăng nhập Google ở ảnh đại diện để đồng bộ giữa các thiết bị.');syncText.setAttribute('role','status');
 add(syncPanel,'p','Kho riêng hỗ trợ tối đa 5.000 câu và 200 MB ảnh. Chỉ đồng bộ thư viện; bài đang làm và lịch sử vẫn lưu riêng trên thiết bị.','muted');
 const actions=add(syncPanel,'div',undefined,'row'),syncButton=button(actions,'↻ Đồng bộ ngay',()=>runSync());
 const autoLabel=add(actions,'label',undefined,'check-label');const auto=add(autoLabel,'input');auto.type='checkbox';autoLabel.append('Tự đồng bộ ảnh và nội dung vào kho riêng của tài khoản này');
 const progress=add(panel,'p','', 'library-operation-status');progress.hidden=true;progress.setAttribute('role','status');
 const stop=button(panel,'Dừng',()=>{operation?.abort();sync.cancel()},'secondary library-stop');stop.hidden=true;
 const cards=add(panel,'div',undefined,'subject-library-grid');let operation=null,profile=null;
 const privacy=add(panel,'p','Tài liệu bạn nhập không tự đăng lên kho cộng đồng. Đồng bộ riêng tư chỉ lưu vào kho của tài khoản Google đang kết nối.','library-privacy-note');
 heading.after(privacy,cards);
 const management=add(panel,'details',undefined,'library-management-details');add(management,'summary','Sao lưu, khôi phục & đồng bộ riêng tư');management.append(toolbar,backupHelp,syncPanel);
 function status(text){progress.textContent=text;progress.hidden=!text}
 const sync=createLibrarySync({base,getToken,getQuestions:getBank,applyQuestions:questions=>setBank(questions,{sync:true}),getGeneration,media,getBlob,getDetails,storage,onConflict:(conflicts,context)=>context?.background||document.body.classList.contains('quiz-active')?null:chooseSyncConflicts(conflicts,context?.getImage,context?.signal),
 beforeApply:async(questions,context)=>{if(questions.length)await recoveryStore.archive(questions,'Bản trên máy trước đồng bộ',{kind:'sync',owner:context.owner});if(context.cloudBefore?.length)await recoveryStore.archive(context.cloudBefore,'Bản kho riêng trước đồng bộ (lấy lại về máy)',{kind:'sync',owner:context.owner})},
 onReview:async(summary,context)=>{const a=summary.device,b=summary.cloud,changing=a.added+a.updated+a.removed+b.added+b.updated+b.removed;if(!changing)return true;if(context.background)return !a.updated&&!a.removed&&!b.updated&&!b.removed;return askConfirm(`Trên máy: thêm ${a.added}, cập nhật ${a.updated}, xoá ${a.removed} câu.\nKho riêng: thêm ${b.added}, cập nhật ${b.updated}, xoá ${b.removed} câu.\nSau đồng bộ: ${summary.total} câu.\n${summary.before.length?'Bản câu cũ sẽ được lưu vào Khôi phục trước khi thay đổi.':'Không có câu cũ trên máy bị thay thế.'}`,{title:'Xem trước đồng bộ riêng tư',okText:'Áp dụng đồng bộ',danger:!!(a.removed||b.removed)})},onStatus:state=>{if(!state.keepText)syncText.textContent=state.text;identity.textContent=state.owner?'Kho riêng · '+state.owner:'Thư viện riêng tư';auto.checked=state.enabled;stop.hidden=!state.busy&&!operation;syncButton.disabled=state.busy||!!operation||!profile;auto.disabled=!profile||!!operation;refreshButtons()}});sync.watch();
 function busy(){return !!operation||sync.isBusy()}
 function refreshButtons(){exportAll.disabled=busy()||!getBank().length;restore.disabled=busy();recover.disabled=busy();for(const b of cards.querySelectorAll('button'))b.disabled=busy()||b.dataset.noReady==='true';syncButton.disabled=busy()||!profile}
 async function deleteQuestions(select,label){
  if(busy()||!canChange())return;
  try{const deleted=await deleteQuestionsSafely({getBank,setBank,select,label,archive:recoveryStore.archive,canChange:()=>!busy()&&canChange(),confirm:questions=>askConfirm(`Xóa riêng ${questions.length} câu của ${label}? Các môn khác và lịch sử vẫn giữ. Câu đã xóa được lưu trong mục Khôi phục trên thiết bị này. Nếu bật đồng bộ riêng tư, việc xóa cũng sẽ đồng bộ sang thiết bị khác.`,{title:'Xóa riêng '+label,okText:'Xóa '+questions.length+' câu',danger:true})});if(deleted){status('Đã xóa riêng '+label+'. Có thể lấy lại bằng nút Khôi phục câu đã xóa.');render()}}
  catch(error){status(error.message)}
 }
 async function showRecovery(){
  if(busy()||!canChange())return;
  const dialog=document.createElement('dialog');dialog.className='library-recovery-dialog';add(dialog,'h2','Khôi phục câu hỏi');
  add(dialog,'p','Các bản xóa mới được giữ trên thiết bị này. Với lần xóa cũ, chỉ lấy lại được các câu còn trong bài đang làm hoặc lịch sử; dùng sao lưu ZIP, Đồng bộ ngay hoặc Kho đề chung để lấy đủ bộ đề.');
  const list=add(dialog,'div'),notice=add(dialog,'p','','muted');notice.setAttribute('role','status');
  if(getSharedRecovery){const sharedList=add(dialog,'div');const find=button(sharedList,'Tìm bộ đề còn trong Kho đề chung',async()=>{
   find.disabled=true;notice.textContent='Đang tìm bộ đề đã lưu trên kho chung…';
   try{const decks=await getSharedRecovery();if(!dialog.isConnected)return;notice.textContent=decks.length?'Chọn bộ đề cần lấy lại. Câu đang có sẽ được giữ.':'Chưa tìm thấy bộ đề trong kho chung.';
    for(const deck of decks){const article=add(sharedList,'article',undefined,'subject-library-card');add(article,'h3',deck.label);add(article,'p',deck.count+' câu trong kho chung');
     const restoreDeck=button(article,'Lấy lại bộ đề này',async()=>{
      if(busy()||!canChange())return;
      if(!await askConfirm(`Lấy lại bộ ${deck.label} (${deck.count} câu) từ kho chung? Các môn và câu đang có vẫn được giữ.`,{title:'Khôi phục từ kho chung',okText:'Lấy lại bộ đề'}))return;
      restoreDeck.disabled=true;
      try{const questions=await deck.load();if(!dialog.isConnected||busy()||!canChange())return;const before=getBank().length;if(!setBank(mergeQuestionBanks(getBank(),questions)))throw Error('Chưa lưu được bộ đề. Dữ liệu cũ vẫn giữ.');notice.textContent=`Đã lấy lại bộ ${deck.label}; thêm ${getBank().length-before} câu. Các câu đang có vẫn giữ nguyên.`;render();renderRecords()}
      catch(error){notice.textContent=error.message}finally{restoreDeck.disabled=false}
     });
    }
   }catch(error){notice.textContent=error.message;find.disabled=false}
  })}
  button(dialog,'Đóng',()=>dialog.close());dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
  let records=[];try{records=await recoveryStore.list()}catch(error){notice.textContent=error.message}
  if(!dialog.isConnected)return;
  const historyQuestions=recoverableQuestions(getBank(),getRecoveryQuestions());
  if(historyQuestions.length)records.push({label:'Bài đang làm và lịch sử (có thể chỉ còn một phần)',questions:historyQuestions});
  function renderRecords(){list.replaceChildren();let available=0;
   for(const record of records){
    if(record.kind==='sync'){
     if(record.owner!==profile?.email?.toLowerCase())continue;available++;
     const article=add(list,'article',undefined,'subject-library-card');add(article,'h3',record.label);add(article,'p',`${record.questions.length} câu trước khi thay đổi · ${new Date(record.createdAt).toLocaleString('vi-VN')}`);
     button(article,'Khôi phục bản câu trước đồng bộ',async()=>{if(busy()||!canChange())return;const original=getBank(),owner=profile?.email?.toLowerCase();if(!await askConfirm(`Lấy lại nội dung cũ của ${record.questions.length} câu? Câu cùng slide sẽ được thay bằng bản trước đồng bộ; câu mới khác vẫn giữ.`,{title:'Khôi phục trước đồng bộ',okText:'Khôi phục',danger:true}))return;if(owner!==profile?.email?.toLowerCase()||owner!==record.owner||getBank()!==original||busy()||!canChange()){notice.textContent='Thư viện hoặc tài khoản đã thay đổi. Hãy mở lại bản khôi phục.';return}try{const keys=new Set(record.questions.map(bankQuestionKey)),replaced=original.filter(q=>keys.has(bankQuestionKey(q)));if(replaced.length)await recoveryStore.archive(replaced,'Trước khi khôi phục bản đồng bộ',{kind:'sync',owner});if(getBank()!==original||owner!==profile?.email?.toLowerCase())throw Error('Thư viện vừa thay đổi. Chưa khôi phục.');if(!setBank(mergeQuestionBanks(original.filter(q=>!keys.has(bankQuestionKey(q))),record.questions)))throw Error('Chưa lưu được bản khôi phục.');notice.textContent='Đã khôi phục các câu đã chọn. Các câu khác được giữ.';render()}catch(error){notice.textContent=error.message}});continue;
    }
    const candidates=recoverableQuestions(getBank(),record.questions);if(!candidates.length)continue;available++;
    const article=add(list,'article',undefined,'subject-library-card');add(article,'h3',record.label);add(article,'p',`${candidates.length} câu có thể lấy lại${record.createdAt?' · '+new Date(record.createdAt).toLocaleString('vi-VN'):''}`);
    button(article,'Khôi phục '+candidates.length+' câu',async()=>{
     if(busy()||!canChange())return;
     if(!await askConfirm(`Thêm lại ${candidates.length} câu từ ${record.label}? Các câu đang có vẫn được giữ.`,{title:'Khôi phục câu hỏi',okText:'Khôi phục'}))return;
     if(!canChange()||busy())return;
     if(!setBank(mergeQuestionBanks(getBank(),candidates))){notice.textContent='Chưa lưu được câu hỏi. Bản khôi phục vẫn được giữ.';return}
     notice.textContent='Đã khôi phục '+candidates.length+' câu. Các môn khác vẫn giữ nguyên.';render();renderRecords();
    });
   }
   if(!available)add(list,'p','Không còn câu nào có thể lấy lại từ bản xóa hoặc lịch sử trên thiết bị này. Bạn có thể khôi phục ZIP, đồng bộ kho riêng hoặc thêm lại đề từ Kho đề chung.');
  }renderRecords();
 }
 async function exportQuestions(questions,name){
  if(busy()||!questions.length)return;operation=new AbortController();refreshButtons();stop.hidden=false;
  try{const originals=new Map(questions.map(q=>[q.id,questionContent(q)]));await media.persist();const result=await createCompleteBackup(questions,{media,getBlob,getDetails,signal:operation.signal,onProgress:p=>status(`Đang đóng gói ${p.current}/${p.total} câu, gồm ảnh gốc…`)});operation.signal.throwIfAborted();
   const replacements=new Map(result.questions.map(q=>[q.id,q]));if(!setBank(getBank().map(q=>originals.get(q.id)===questionContent(q)?replacements.get(q.id)||q:q)))throw Error('Chưa lưu được ảnh vào thư viện trên máy.');
   download(result.blob,`${name.replace(/[^a-zA-Z0-9._-]/g,'_')}-${new Intl.DateTimeFormat('sv-SE').format(new Date())}.zip`);status(`Đã tạo sao lưu đủ ${result.questions.length} câu và ${result.images.size} ảnh. Giữ file ZIP này để khôi phục độc lập sau này.`);
  }catch(error){status(error.name==='AbortError'?'Đã dừng tạo sao lưu; thư viện cũ vẫn được giữ.':error.message)}finally{operation=null;stop.hidden=!sync.isBusy();refreshButtons()}
 }
 async function runSync(){if(busy()||!canChange())return;try{if(!profile)throw Error('Đăng nhập Google ở ảnh đại diện trước khi đồng bộ.');if(storage.getItem('sot-private-library-owner')!==profile.email?.toLowerCase()&&!await askConfirm(`Hợp nhất thư viện trên máy với kho riêng của ${profile.email}? Câu hỏi và ảnh sẽ được lưu riêng theo tài khoản này, không đăng vào Kho đề chung.`,{title:'Đồng bộ riêng tư',okText:'Đồng bộ'}))return;await sync.sync();render()}catch(error){syncText.textContent=error.message}finally{refreshButtons()}}
 auto.onchange=async()=>{if(!canChange()){auto.checked=sync.enabled;return}try{sync.setEnabled(auto.checked);if(auto.checked)await runSync()}catch(error){syncText.textContent=error.message;auto.checked=false}};
 function render(){cards.replaceChildren();const bank=getBank(),groups=practiceSubjects(bank).sort((a,b)=>Number(bank.some(q=>subjectKey(q)===b.key&&readyForPractice(q)))-Number(bank.some(q=>subjectKey(q)===a.key&&readyForPractice(q))));
  for(const group of groups){
   const questions=bank.filter(q=>subjectKey(q)===group.key),ready=questions.filter(readyForPractice).length,community=questions.filter(q=>q.sharedDeck).length;
   const article=add(cards,'article',undefined,'subject-library-card personal-subject-card'),top=add(article,'div',undefined,'personal-subject-top');
   add(top,'span',community===questions.length?'Từ kho cộng đồng':community?'Nguồn riêng + cộng đồng':'Tài liệu nhập riêng','personal-subject-badge');
   add(top,'span','THƯ VIỆN CỦA BẠN','personal-subject-kicker');add(article,'h3',group.label);
   const metrics=add(article,'div',undefined,'personal-subject-metrics');add(metrics,'strong',String(ready));add(metrics,'span',`câu sẵn sàng / ${questions.length} câu`);
   add(article,'p',`${new Set(questions.map(q=>q.sourceId)).size} tài liệu · giữ nguyên thứ tự lựa chọn`,'personal-subject-caption');
   const start=button(article,ready?'Vào ôn ngay →':'Chưa có câu đủ đáp án',()=>{if(canChange())onPractice(group.key)},'personal-subject-start');start.dataset.noReady=String(!ready);start.setAttribute('aria-label',`Ôn môn ${group.label}`);
   const more=add(article,'details',undefined,'personal-subject-more');add(more,'summary','Quản lý môn');const row=add(more,'div',undefined,'row');button(row,'Sao lưu môn',()=>exportQuestions(questions,group.label));button(row,'Xóa môn',()=>deleteQuestions(q=>subjectKey(q)===group.key,group.label),'text-button danger');
   const updated=Math.max(0,...questions.map(q=>q.updatedAt||q.savedAt||0));if(updated)add(more,'small','Cập nhật: '+new Date(updated).toLocaleString('vi-VN'));
  }
  if(!groups.length)add(cards,'p','Chưa có môn nào được lưu. Thêm tài liệu hoặc khôi phục bản sao lưu để bắt đầu.','muted');refreshButtons();
 }
 const originalExport=document.getElementById('exportBank').onclick,originalImport=document.getElementById('bankFile').onchange;
 const lightweight=button(document.getElementById('exportBank').parentElement,'Xuất JSON (không ảnh)',originalExport);lightweight.id='exportJsonBank';
 document.getElementById('exportBank').textContent='↓ Sao lưu cả ảnh';document.getElementById('exportBank').onclick=()=>exportQuestions(getBank(),'thu-vien');
 document.getElementById('bankFile').accept='.json,.zip,.sot,application/json,application/zip';
 document.getElementById('bankFile').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;const signature=new Uint8Array(await file.slice(0,4).arrayBuffer());if(signature[0]!==80||signature[1]!==75){await originalImport(event);return}
  try{if(busy()||!canChange())return;operation=new AbortController();refreshButtons();stop.hidden=false;status('Đang kiểm tra bản sao lưu và mã kiểm tra từng ảnh…');
   if(file.size>256*1024*1024)throw Error('File sao lưu vượt 256 MB. Hãy dùng bản sao lưu riêng từng môn.');const result=await readCompleteBackup(file);operation.signal.throwIfAborted();let count=0;for(const [id,blob]of result.images){operation.signal.throwIfAborted();await media.put(blob,id);status(`Đang giữ ảnh ${++count}/${result.images.size} trên máy…`)}for(const q of result.questions)if(q.mediaId)await media.link(q,q.mediaId);
   operation.signal.throwIfAborted();const before=getBank().length,merged=mergeQuestionBanks(getBank(),result.questions);if(!setBank(merged))throw Error('Chưa lưu được thư viện khôi phục. Dữ liệu cũ vẫn giữ.');status(`Đã khôi phục ${result.questions.length} câu và ${result.images.size} ảnh; thêm ${merged.length-before} câu mới. Các môn cũ vẫn được giữ.`);render();
  }catch(error){status(error.name==='AbortError'?'Đã dừng khôi phục; thư viện cũ vẫn được giữ.':error.message)}finally{operation=null;event.target.value='';stop.hidden=!sync.isBusy();refreshButtons()}
 };
 render();return {render,deleteQuestions,deleteSubject:key=>{const group=practiceSubjects(getBank()).find(g=>g.key===key);if(group)return deleteQuestions(q=>subjectKey(q)===key,group.label)},changed(){render();sync.changed()},account(value){if(profile?.email!==value?.email)document.querySelectorAll('.library-recovery-dialog,.library-conflict-dialog').forEach(d=>d.close());profile=value;sync.account(value);refreshButtons()},isBusy:busy,isApplying:sync.isApplying,pause(){operation?.abort();sync.cancel()},sync};
}
