(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DragonFireSettings=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function normalizeDragonFireIntervals(value){return Array.from({length:4},(_,level)=>Array.from({length:12},(_,dragon)=>{
  const v=Array.isArray(value?.[level])?value[level][dragon]:null;
  return typeof v==='number'&&Number.isFinite(v)?Math.round(Math.max(.3,Math.min(30,v))*100)/100:null;
 }));}
 return Object.freeze({normalizeDragonFireIntervals});
});
