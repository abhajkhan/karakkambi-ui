import {test,expect} from '@playwright/test';
const live=page=>page.locator('.chat-header').getByText('Live',{exact:true});
const open=async page=>{await page.goto('/');await expect(live(page)).toBeVisible({timeout:60000});await expect(page.getByText('Kambi load aavunnu...')).toHaveCount(0);};
test('two independent sessions deliver messages and remote typing',async({browser,baseURL})=>{
 const a=await browser.newContext({baseURL}),b=await browser.newContext({baseURL});
 try{
 const p=await a.newPage(),q=await b.newPage();
 await open(p);await open(q);
 const message='[QA automated] browser hello '+Date.now();
 await p.getByRole('textbox',{name:'Message',exact:true}).fill(message);
 await expect(q.locator('.living-typing')).toHaveClass(/active/);
 await expect(p.locator('.living-typing')).not.toHaveClass(/active/);
 await p.getByRole('button',{name:'Send message',exact:true}).click();
 await expect(q.getByText(message,{exact:true})).toBeVisible();
 await expect(p.getByText(message,{exact:true})).toHaveCount(1);
 await expect(p.getByRole('textbox',{name:'Message',exact:true})).toHaveValue('');
 await expect(q.locator('.living-typing')).not.toHaveClass(/active/);
 await q.reload();await expect(q.getByText(message,{exact:true})).toBeVisible();
 }finally{await a.close();await b.close();}
});
test('theme persists, drafts are preserved and mood caption stays removed',async({page})=>{
 await open(page);
 await page.getByRole('button',{name:/Theme: auto/}).click();
 await expect(page.locator('.living-world')).toHaveClass(/\bday\b/);
 await page.reload();await expect(live(page)).toBeVisible();await expect(page.locator('.living-world')).toHaveClass(/\bday\b/);
 await page.getByRole('textbox',{name:'Message',exact:true}).fill('Keep my draft');
 await page.getByRole('button',{name:'Suggest a topic'}).click();
 await expect(page.getByRole('textbox',{name:'Message',exact:true})).toHaveValue('Keep my draft');
 await expect(page.locator('.pet-caption')).toHaveCount(0);
});
test('mobile composer fits and PWA manifest is available',async({page})=>{
 await page.setViewportSize({width:360,height:740});
 await open(page);
 for(const name of ['Message','Suggest a topic','Upload image','Record voice message','Send message']){
 const element=name==='Message'?page.getByRole('textbox',{name,exact:true}):page.getByRole('button',{name,exact:true});
 await expect(element).toBeVisible();const rect=await element.boundingBox();
 expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(361);
 }
 const response=await page.request.get('/manifest.json');expect(response.ok()).toBeTruthy();expect((await response.json()).display).toBe('standalone');
 await expect(page.getByRole('button',{name:'Notification settings'})).toBeVisible();
});
test('reconnection recovers a message sent while offline',async({browser,baseURL})=>{
 const a=await browser.newContext({baseURL}),b=await browser.newContext({baseURL});
 try{
 const p=await a.newPage(),q=await b.newPage();await open(p);await open(q);
 await a.setOffline(true);await expect(p.locator('.chat-header').getByText('Connecting',{exact:true})).toBeVisible({timeout:45000});
 const message='[QA automated] offline recovery '+Date.now();
 await q.getByRole('textbox',{name:'Message',exact:true}).fill(message);await q.getByRole('button',{name:'Send message',exact:true}).click();await expect(q.getByText(message,{exact:true})).toBeVisible();
 await a.setOffline(false);await expect(live(p)).toBeVisible({timeout:45000});await expect(p.getByText(message,{exact:true})).toBeVisible({timeout:15000});
 }finally{await a.close();await b.close();}
});

test('initial viewport opens at latest message even when REST finishes before socket connection',async({page})=>{
 await page.setViewportSize({width:360,height:740});
 const now=Date.now();
 const messages=Array.from({length:40},(_,i)=>({id:(i+1).toString(16).padStart(24,'0'),text:'Viewport fixture '+i,createdAt:new Date(now-40000+i*1000).toISOString()}));
 await page.route('**/api/messages*',route=>route.fulfill({json:{messages},headers:{'access-control-allow-origin':'http://localhost:5173'}}));
 await page.routeWebSocket('**/socket.io/**',ws=>{setTimeout(()=>{const server=ws.connectToServer();server.onMessage(message=>ws.send(message));ws.onMessage(message=>server.send(message));},1500);});
 await open(page);
 await expect(page.getByText('Viewport fixture 39',{exact:true})).toBeInViewport();
 await expect.poll(()=>page.locator('.living-feed').evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop)).toBeLessThan(5);
 await page.locator('.living-feed').evaluate(el=>{el.scrollTop=0});
 await expect(page.getByText('Viewport fixture 0',{exact:true})).toBeInViewport();
 await expect(page.getByRole('button',{name:'Latest messages'})).toBeVisible();
 await page.getByRole('button',{name:'Latest messages'}).click();
 await expect(page.getByText('Viewport fixture 39',{exact:true})).toBeInViewport();
});

test('Oru topic rotates suggestions without overwriting edited drafts',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);
 const input=page.getByRole('textbox',{name:'Message',exact:true}),topic=page.getByRole('button',{name:'Suggest a topic'});
 await topic.click();await expect(input).not.toHaveValue('');
 for(let i=0;i<6;i++){const previous=await input.inputValue();await topic.click();await expect(input).not.toHaveValue(previous);}
 const edited=(await input.inputValue())+' my thoughts';await input.fill(edited);await topic.click();await expect(input).toHaveValue(edited);
 await input.fill('');await topic.click();await expect(input).not.toHaveValue('');
});

test('rapid mobile topic taps do not focus composer or resize chat',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 try{
  const page=await context.newPage();await open(page);
  const input=page.getByRole('textbox',{name:'Message',exact:true}),topic=page.getByRole('button',{name:'Suggest a topic'});
  const original=await topic.boundingBox();
  const worldHeight=await page.locator('.living-world').evaluate(el=>el.clientHeight);
  await page.evaluate(()=>{window.__topicFocusCount=0;document.querySelector('input[aria-label="Message"]').addEventListener('focus',()=>window.__topicFocusCount++);});
  await topic.tap();await expect(input).not.toHaveValue('');
  for(let i=0;i<8;i++){const previous=await input.inputValue();await topic.tap();await expect(input).not.toHaveValue(previous);}
  await expect(input).not.toBeFocused();
  expect(await page.evaluate(()=>window.__topicFocusCount)).toBe(0);
  expect(await page.locator('.living-world').evaluate(el=>el.clientHeight)).toBe(worldHeight);
  const after=await topic.boundingBox();expect(Math.abs(after.y-original.y)).toBeLessThan(2);expect(Math.abs(after.x-original.x)).toBeLessThan(2);
  await input.focus();await topic.tap();await expect(input).toBeFocused();
 }finally{await context.close();}
});

test('swiping beyond the oldest message preserves chat history and viewport',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  const page=await context.newPage();const now=Date.now();
  const messages=Array.from({length:40},(_,i)=>({id:(i+1).toString(16).padStart(24,'0'),text:'Oldest fixture '+i,createdAt:new Date(now-40000+i*1000).toISOString()}));
  let historyRequests=0;
  await page.route('**/api/messages*',route=>{historyRequests++;return route.fulfill({json:{messages},headers:{'access-control-allow-origin':'http://localhost:5173'}});});
  await open(page);const feed=page.locator('.living-feed');
  await expect(page.getByText('Oldest fixture 39',{exact:true})).toBeInViewport();
  await feed.evaluate(el=>{el.scrollTop=0});
  await expect(page.getByText('Oldest fixture 0',{exact:true})).toBeInViewport();
  const before=historyRequests;
  for(let i=0;i<3;i++)await feed.evaluate(el=>{
    const start=new Touch({identifier:1,target:el,clientX:100,clientY:180});
    const end=new Touch({identifier:1,target:el,clientX:100,clientY:350});
    el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[start],changedTouches:[start]}));
    el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[end]}));
  });
  await expect(page.getByText('Oldest fixture 0',{exact:true})).toBeInViewport();
  await expect(page.getByText('Oldest fixture 39',{exact:true})).toHaveCount(1);
  expect(historyRequests).toBe(before);
  expect(await feed.evaluate(el=>el.scrollTop)).toBeLessThan(5);
 }finally{await context.close();}
});

test('notification settings closes outside but stays open for internal interaction',async({page})=>{
 await open(page);const trigger=page.getByRole('button',{name:'Notification settings'}),panel=page.getByRole('dialog',{name:'Notification settings'});
 await trigger.click();await expect(panel).toBeVisible();
 await panel.getByText('Choose how you receive message alerts.').click();await expect(panel).toBeVisible();
 await page.locator('.chat-header h1').click();await expect(panel).toHaveCount(0);await expect(trigger).toHaveAttribute('aria-expanded','false');
 await trigger.click();await expect(panel).toBeVisible();await page.keyboard.press('Escape');await expect(panel).toHaveCount(0);
});
test('first installed launch invites notification opt-in once',async({page})=>{
 await page.addInitScript(()=>{
  const original=window.matchMedia.bind(window);
  window.matchMedia=query=>query==='(display-mode: standalone)'?{...original(query),matches:true,addEventListener(){},removeEventListener(){}}:original(query);
  Object.defineProperty(Notification,'permission',{configurable:true,get:()=> 'default'});
  window.__permissionRequests=0;
  Notification.requestPermission=async()=>{window.__permissionRequests++;return 'denied'};
 });
 await open(page);const invitation=page.getByRole('dialog',{name:'Enable message notifications'});
 await expect(invitation).toBeVisible();expect(await page.evaluate(()=>window.__permissionRequests)).toBe(0);
 await invitation.getByRole('button',{name:'Maybe later'}).click();await expect(invitation).toHaveCount(0);
 await page.reload();await expect(live(page)).toBeVisible();await expect(invitation).toHaveCount(0);
});

test('composer has left mascot and right upload, rejects oversized files and cancels reply without losing draft',async({page})=>{
 await page.setViewportSize({width:360,height:740});
 const fixture={id:'abcdefabcdefabcdefabcdef',text:'Reply fixture',createdAt:new Date().toISOString()};
 await page.route('**/api/messages*',route=>route.fulfill({json:{messages:[fixture]},headers:{'access-control-allow-origin':'http://localhost:5173'}}));
 let uploads=0;await page.route('**/api/upload/image',route=>{uploads++;return route.abort()});
 await open(page);
 const field=page.locator('.composer-field'),mascot=field.getByRole('button',{name:'Suggest a topic'}),input=field.getByRole('textbox',{name:'Message'}),upload=field.getByRole('button',{name:'Upload image'});
 const [m,i,u]=await Promise.all([mascot.boundingBox(),input.boundingBox(),upload.boundingBox()]);
 expect(m.x+m.width).toBeLessThanOrEqual(i.x+1);expect(i.x+i.width).toBeLessThanOrEqual(u.x+1);
 await expect(page.locator('.living-prompt')).toHaveCount(0);
 await input.fill('Keep this draft');
 const bubble=page.getByText('Reply fixture',{exact:true});await expect(bubble).toBeInViewport();
 const box=await bubble.boundingBox();await page.mouse.move(box.x+8,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+65,box.y+box.height/2,{steps:5});await page.mouse.up();
 await expect(page.getByRole('button',{name:'Cancel reply'})).toBeVisible();await page.getByRole('button',{name:'Cancel reply'}).click();await expect(page.locator('.chat-reply')).toHaveCount(0);await expect(input).toHaveValue('Keep this draft');
 await page.locator('input[type=file]').setInputFiles({name:'too-large.png',mimeType:'image/png',buffer:Buffer.alloc(5*1024*1024+1)});
 await expect(page.getByRole('alert')).toHaveText('Images must be 5 MB or smaller.');expect(uploads).toBe(0);
});

test('valid static photo is optimized before upload with matching encoded MIME',async({page})=>{
 await open(page);
 const source=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1200;const x=c.getContext('2d');const gradient=x.createLinearGradient(0,0,2400,1200);gradient.addColorStop(0,'#b8cfe9');gradient.addColorStop(1,'#603d76');x.fillStyle=gradient;x.fillRect(0,0,2400,1200);return c.toDataURL('image/png').split(',')[1];});
 const original=Buffer.from(source,'base64');let received;
 await page.route('**/api/upload/image',async route=>{received={type:route.request().headers()['content-type'],body:route.request().postDataBuffer()};await route.fulfill({status:502,json:{error:'mock provider unavailable'},headers:{'access-control-allow-origin':'http://localhost:5173'}});});
 await page.locator('input[type=file]').setInputFiles({name:'large.png',mimeType:'image/png',buffer:original});
 await expect(page.getByText('Image storage failed. Try again.')).toBeVisible();
 expect(received.type).toBe('image/webp');expect(received.body.length).toBeLessThan(original.length);expect(received.body.toString('ascii',0,4)).toBe('RIFF');expect(received.body.toString('ascii',8,12)).toBe('WEBP');
 const dims=await page.evaluate(async base64=>{const img=new Image();img.src='data:image/webp;base64,'+base64;await img.decode();return [img.naturalWidth,img.naturalHeight];},received.body.toString('base64'));expect(dims).toEqual([1920,960]);
});
