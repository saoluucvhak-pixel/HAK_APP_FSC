'use strict';
const form=document.getElementById('adminForm');
const user=document.getElementById('adminUser');
const password=document.getElementById('adminPassword');
const submit=document.getElementById('adminSubmit');
const cancel=document.getElementById('adminCancel');
form.addEventListener('submit',e=>{
  e.preventDefault();
  if(submit.disabled)return;
  submit.disabled=true;
  window.adminPrompt.submit(user.value,password.value);
  password.value='';
  user.value='';
  document.getElementById('adminFeedback').textContent='Đang xác thực…';
});
cancel.addEventListener('click',()=>{
  password.value='';
  window.adminPrompt.cancel();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    e.preventDefault();
    password.value='';
    window.adminPrompt.cancel();
  }
});
