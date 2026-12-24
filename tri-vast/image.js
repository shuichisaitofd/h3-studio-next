/* TriPrism test page: machines started here (RunPod and Vast) use the test image
   (TriPrism and the DMAD / PDMD LoRAs are fetched at start). b3/runpod.js keeps its image in a private variable,
   so the image of its start request is replaced here; every other request passes through untouched. */
(function(){
  var IMAGE='ghcr.io/shuichisaitofd/runpod-h3-mobile:h3-tri-vast-85362950b043e7bcaf3755d1fd336924d8aca0e8';
  window.H3_IMAGE=IMAGE; // vast.js reads this
  var inner=window.fetch.bind(window);
  window.fetch=async function(input,init){
    var url=typeof input==='string'?input:(input&&input.url)||'';
    if(/\/h3modal\/runpod\/watch$/.test(url)){
      var b=JSON.parse(init.body);b.image=IMAGE; // fails (and starts nothing) if the request ever changes shape
      init=Object.assign({},init,{body:JSON.stringify(b)});
    }
    return inner(input,init);
  };
})();
