const controls=['Space','KeyW','ArrowUp','ArrowDown','KeyA','KeyD','ArrowLeft','ArrowRight'];
export function bindInput(keys, press, inIntro){
window.onkeydown=e=>{if(inIntro())return;if(controls.includes(e.code)&&!(e.code==='Space'&&document.activeElement?.tagName==='BUTTON')){e.preventDefault();if(!e.repeat)press(e.code)}};window.onkeyup=e=>keys.delete(e.code);
for(const b of document.querySelectorAll('[data-key]')){b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);press(b.dataset.key)};b.onlostpointercapture=()=>keys.delete(b.dataset.key)}
}
