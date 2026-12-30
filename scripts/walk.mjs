// Opens every screen in headless Chrome, saves screenshots, tries saving an entry, and prints any page errors.
// Usage: node scripts/walk.mjs http://localhost:3000 /tmp/worktrack-shots
// Needs Google Chrome at the macOS path below. Chrome profile folders (p-*) are left in the output folder.
import { spawn } from "node:child_process"; import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
const [,, base, out] = process.argv, port = 9400 + Math.floor(Math.random()*400);
mkdirSync(out, { recursive: true });
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new","--hide-scrollbars",`--remote-debugging-port=${port}`,`--user-data-dir=${mkdtempSync(out+"/p-")}`,"--window-size=1280,900","about:blank"],{stdio:"ignore"});
const sleep = ms => new Promise(r=>setTimeout(r,ms)); let t;
for (let i=0;i<40&&!t;i++){ await sleep(250); try{ t=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type==="page"); }catch{} }
const ws=new WebSocket(t.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r); let n=0; const w={}, errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id)w[m.id]?.(m); else if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text+" "+(m.params.exceptionDetails.exception?.description??"").slice(0,300)); else if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")errs.push(JSON.stringify(m.params.args.map(a=>a.value??a.description)).slice(0,300)); else if(m.method==="Page.javascriptDialogOpening"){console.log("dialog:",m.params.message);send("Page.handleJavaScriptDialog",{accept:true});}};
const send=(method,params={})=>new Promise(r=>{w[++n]=r;ws.send(JSON.stringify({id:n,method,params}))});
const js=async x=>{const r=await send("Runtime.evaluate",{expression:`(async()=>{${x}})()`,awaitPromise:true,returnByValue:true}); if(r.result.exceptionDetails)console.log("FAIL",x.slice(0,80),r.result.exceptionDetails.exception?.description?.slice(0,200)); return r.result.result?.value;};
const H=`window.B=t=>{const b=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()===t).pop();if(!b)throw Error('no button '+t);b.click()};window.S=(el,v)=>{Object.getOwnPropertyDescriptor((el.tagName==='SELECT'?HTMLSelectElement:HTMLInputElement).prototype,'value').set.call(el,v);el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))};window.F=n=>[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith(n)).querySelector('select');`;
const go=async q=>{await send("Page.navigate",{url:base+q}); for(let i=0;i<40;i++){await sleep(250); if(await js("return !!document.querySelector('.banner')"))break;} await js(H);};
const shot=async(name,h=1100)=>{await send("Emulation.setDeviceMetricsOverride",{width:1280,height:h,deviceScaleFactor:1,mobile:false}); await sleep(900); console.log(name,await js("return 'overflow '+(document.documentElement.scrollWidth-innerWidth)+', page height '+document.documentElement.scrollHeight")); const r=await send("Page.captureScreenshot",{format:"png"}); writeFileSync(`${out}/${name}.png`,Buffer.from(r.result.data,"base64"));};
await send("Runtime.enable"); await send("Page.enable");
await go("/"); 
await js("document.querySelector('.person-card:nth-child(3)').click()"); await sleep(400); await js("B('Show daily entries')"); await shot("person",1500);
await js("B('Daily')"); await shot("daily",1300); await js("B('Edit day')"); await shot("daydialog",800); await js("B('Next: add output')"); await shot("dayoutput",900); await js("B('Close')");
await js("B('Working hours')"); await shot("hours",1050);
await go("/?view=employee"); await js("S(F('Department'),'design')"); await sleep(400); await js("B('Add task')"); await shot("task",800); await js("B('Cancel')"); await sleep(300);
await js("[...document.querySelectorAll('.pick[data-step]')][1].click()"); await shot("output",1700);
await js("B('Monthly summary')"); await shot("month",1200);
await js("B('Log my day')"); await sleep(400);
console.log("saving:", await js("const i=[...document.querySelectorAll('td input')][0];const was=i.value;S(i,'5');B('Next: add output');await new Promise(r=>setTimeout(r,500));const b=[...document.querySelectorAll('.save-bar button')];b.at(-1).click();await new Promise(r=>setTimeout(r,700));return [was,b.map(x=>x.textContent),document.querySelector('[role=status]')?.textContent,document.querySelector('[role=alert]')?.textContent]"));
console.log("errors:",errs.length?errs:"none"); ws.close(); chrome.kill();
