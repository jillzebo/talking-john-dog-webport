/* Loading-panel appearance follows the supplied Talking Tom port. The existing
 * John runtime still performs all payload fetching, verification and mounting. */
(function(){
  var panel=document.getElementById('payload-loader'),status=document.getElementById('status');
  var bar=document.getElementById('payload-progress'),detail=document.getElementById('payload-detail');
  var actions=document.getElementById('payload-actions'),notice=document.getElementById('port-notice');
  var total=0,shown=false,failed=false,started=performance.now(),lastRaw='';
  var retry=document.getElementById('payload-retry');
  retry.addEventListener('click',function(){retry.disabled=true;location.reload();});
  document.getElementById('payload-logs').addEventListener('click',function(){showLogs(true);});
  function error(message){
    if(failed)return;
    failed=true;panel.hidden=false;status.textContent=shown?'The game stopped responding':'Could not start the original game';
    if(shown){
      var before=Number(Module._arecomp_frame_count());
      var recovery=setInterval(function(){
        if(Module.portDisposing){clearInterval(recovery);return;}
        if(Number(Module._arecomp_frame_count())<=before+2)return;
        clearInterval(recovery);
        failed=false;crashed=false;panel.hidden=true;status.textContent='';
        if(panel.contains(document.activeElement))canvas.focus({preventScroll:true});
        addLog('[web] Game resumed after a runtime warning.');
      },250);
    }
    detail.textContent=message;actions.hidden=false;bar.hidden=true;
    document.getElementById('port-log-toggle').dataset.error='';
  }
  function updateStatus(raw){
    raw=String(raw||'');lastRaw=raw;
    if(/could not save progress/i.test(raw)&&shown){notice.textContent=raw;notice.hidden=false;return;}
    if(failed)return;
    if(/failed|runtime error|could not restore|payload error|abort:/i.test(raw)){
      if(shown){status.textContent='';browserError(raw);}else error(raw);
      return;
    }
    if(!raw){if(!shown)status.textContent='Starting original game…';else notice.hidden=true;return;}
    var file=raw.match(/([a-z0-9-]+)\.part(\d+)\.bin/i);
    status.textContent=file?(file[1]==='index'?'Loading original executable…':file[1]==='original-assets'?'Loading original assets…':'Preparing original runtime…'):raw;
  }
  Module.setStatus=updateStatus;
  // A few native/save failure paths set the status element directly.
  new MutationObserver(function(){
    var text=status.textContent;
    if(!failed&&/runtime error|could not restore|could not save|payload error/i.test(text))updateStatus(text);
  }).observe(status,{childList:true,characterData:true,subtree:true});
  fetch('payload-manifest.json',{cache:'no-store'}).then(function(response){
    if(!response.ok)throw Error('Manifest HTTP '+response.status);
    return response.json();
  }).then(function(manifest){
    if(manifest.format!==1||!Array.isArray(manifest.payloads))throw Error('Invalid payload manifest');
    total=manifest.payloads.reduce(function(sum,p){if(!Number.isSafeInteger(p.bytes)||p.bytes<=0)throw Error('Invalid payload size');return sum+p.bytes;},0);
  }).catch(function(reason){error(reason.message+'. Check the supplied files and retry.');});
  var timer=setInterval(function(){
    if(failed)return;
    if(document.hidden){started=performance.now();return;}
    var verified=(Module.portExecutableVerifiedBytes||0)+(Module.portPayloadStats?.verifiedBytes||0);
    if(total){bar.max=total;bar.value=Math.min(total,verified);detail.textContent=(verified/1000000).toFixed(1)+' / '+(total/1000000).toFixed(1)+' MB verified';}
    if(verified&&verified>=total&&total){status.textContent='Starting original game…';bar.removeAttribute('value');}
    var frames=0;
    if(Module.portPersistenceReady&&Module._arecomp_frame_count){try{frames=Number(Module._arecomp_frame_count());}catch(ignore){}}
    // Reveal the original splash/menu once it is actually rendering, not merely
    // when Wasm instantiation or asset mounting reports completion.
    if(frames>=5){
      shown=true;status.textContent='';panel.hidden=true;clearInterval(timer);
      if(document.activeElement===document.body||panel.contains(document.activeElement))canvas.focus({preventScroll:true});
    }else if(performance.now()-started>90000){
      detail.textContent='Startup is taking longer than expected. Open Logs for details or retry.';
      actions.hidden=false;
    }
  },125);
  Module.portLoadingUI={fail:error,status:updateStatus};
})();
