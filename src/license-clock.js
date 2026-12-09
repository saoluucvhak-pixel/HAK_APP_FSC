'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
// Local offline rollback detection, not a trusted external time source.
class LicenseClock {
  /* onMissing (TC-71, MẶC ĐỊNH KHÔNG CÓ → hành vi cũ): hàm gọi khi file đồng hồ không tồn tại; trả {floor} (ms) để dựng lại mốc,
   * hoặc ném lỗi để từ chối (src/clock-anchor.js). floorOf: hàm trả mốc dự phòng (ms) luôn được lấy max kể cả khi file còn (chống khôi phục file đồng hồ cũ). */
  constructor({dir,protect,unprotect,now=Date.now,tolerance=120000,checkpoint=60000,readOnly=false,onMissing=null,floorOf=null}) {
    this.file=path.join(dir,'license-clock.bin');
    this.protect=protect;this.unprotect=unprotect;this.now=now;
    this.tolerance=tolerance;this.checkpoint=checkpoint;
    this.high=0;this.saved=0;this.loaded=false;
    this.readOnly=readOnly;this.onMissing=onMissing;this.floorOf=floorOf;
  }
  load(requireExisting=false) {
    if(this.loaded&&!requireExisting)return;
    let raw;
    try{raw=fs.readFileSync(this.file);}
    catch(e){
      if(e.code==='ENOENT'&&!requireExisting){
        if(this.onMissing){const r=this.onMissing();if(Number.isSafeInteger(r?.floor)&&r.floor>0)this.high=Math.max(this.high,r.floor);}
        this.loaded=true;return;
      }
      throw e;
    }
    const d=JSON.parse(this.unprotect(raw));
    if(d?.v!==1||!Number.isSafeInteger(d.high)||d.high<=0)throw Error('Invalid license clock state');
    if(requireExisting&&d.high<this.saved)throw Error('License clock state regressed');
    this.high=Math.max(this.high,d.high);this.saved=d.high;this.loaded=true;
    if(this.floorOf){const f=this.floorOf();if(Number.isSafeInteger(f)&&f>this.high)this.high=f;}
  }
  persist() {
    const tmp=this.file+'.'+randomBytes(8).toString('hex')+'.tmp';
    fs.mkdirSync(path.dirname(this.file),{recursive:true});
    try{
      fs.writeFileSync(tmp,this.protect(JSON.stringify({v:1,high:this.high})),{flag:'wx',mode:0o600});
      fs.renameSync(tmp,this.file);
      this.saved=this.high;
    }finally{fs.rmSync(tmp,{force:true});}
  }
  check({force=false, requireExisting=false}={}) {
    try{
      this.load(requireExisting);
      const wall=this.now();
      if(!Number.isSafeInteger(wall)||wall<=0)throw Error('Invalid system time');
      if(wall+this.tolerance<this.high)return {ok:false,code:'CLOCK_ROLLBACK',error:'Đồng hồ hệ thống đã bị lùi. Hãy kiểm tra ngày giờ máy.'};
      this.high=Math.max(this.high,wall);
      if(!this.readOnly&&(!this.saved||force||this.high-this.saved>=this.checkpoint))this.persist();
      return {ok:true,now:this.high};
    }catch(_){return {ok:false,code:'CLOCK_UNAVAILABLE',error:'Không xác minh được trạng thái thời gian giấy phép.'};}
  }
}
module.exports={LicenseClock};
