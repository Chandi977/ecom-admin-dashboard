const { test, expect } = require('@playwright/test');
test('newsletter designer exports inline table layouts and reopens the editable project', async ({ page }) => {
 const errors=[]; page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/uploadImage', route => route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, data: { url: 'https://example.com/uploaded-promo.png' } }) }));
 await page.goto('http://127.0.0.1:3017/tests/email-designer.html');
 await expect(page.locator('.gjs-block')).toHaveCount(11);
 await expect(page.locator('#exported')).toContainText('Welcome to our store');
 expect(await page.evaluate(()=>typeof window.Buffer.isBuffer)).toBe('function');
 await page.evaluate(()=>window.emailDesignerTest.editor().AssetManager.open());
 const uploadInput=page.locator('.gjs-am-file-uploader input[type=file]');
 await expect(uploadInput).toBeEnabled();
 const chooserPromise=page.waitForEvent('filechooser');
 await uploadInput.click();
 const chooser=await chooserPromise;
 await chooser.setFiles({name:'promo.png',mimeType:'image/png',buffer:Buffer.from('image-data')});
 await expect(page.locator('.gjs-am-assets')).toContainText('promo.png');
 await page.evaluate(()=>window.emailDesignerTest.editor().AssetManager.close());
 expect(await page.evaluate(()=>window.emailDesignerTest.editor().AssetManager.getAll().at(0).getSrc())).toBe('https://example.com/uploaded-promo.png');
 await page.getByRole('button',{name:'Add image',exact:true}).click();
 await page.locator('.gjs-am-add-asset input').fill('https://example.com/from-url.png');
 await page.locator('.gjs-am-add-asset button').click();
 await expect(page.locator('#exported')).toContainText('https://example.com/from-url.png');
 const preserved=await page.evaluate(()=>window.emailDesignerTest.snapshot().html);
 expect(preserved).toContain('uploaded-promo.png');
 expect((preserved.match(/<img /g)||[]).length).toBe(2);

 const frame=page.frameLocator('.gjs-frame');
 await frame.getByText('Welcome to our store').dblclick();
 await page.keyboard.press('Control+A'); await page.keyboard.type('Our summer collection');
 await page.getByRole('button',{name:'Add content',exact:true}).click();
 await expect(page.locator('#exported')).toContainText('Our summer collection');
 await page.evaluate(()=>{
  const editor=window.emailDesignerTest.editor();
  const content=editor.BlockManager.get('sect50').get('content');
  const row=editor.getWrapper().append(content)[0];
  const cells=row.find('td');
  cells[0].append({type:'image',attributes:{src:'https://example.com/one.png',alt:'First product'},style:{width:'100%',height:'auto'}});
  cells[1].append({type:'link',attributes:{href:'https://example.com/product'},components:[{type:'image',attributes:{src:'https://example.com/two.png',alt:'Second product'},style:{width:'100%',height:'auto'}}]});
  editor.select(cells[1].components().at(0));
 });
 await expect(page.locator('#exported')).toContainText('Second product');
 const output=await page.evaluate(()=>window.emailDesignerTest.snapshot());
 expect(output.html).toContain('https://example.com/product');
 expect(output.html).toMatch(/style=/); expect(output.html).not.toMatch(/position:\s*absolute/);
 expect(output.project.pages.length).toBeGreaterThan(0);
 await page.locator('#reopen').click();
 await expect(page.locator('#exported')).toContainText('Second product');
 await expect(page.frameLocator('.gjs-frame').getByText('Our summer collection')).toBeVisible();
 expect(errors).toEqual([]);
 await page.screenshot({path:'test-results/email-designer.png',fullPage:true});
});

for (const kind of ['image','text']) test(`moves existing ${kind} between columns with the mouse`, async ({page})=>{
 await page.goto('http://127.0.0.1:3017/tests/email-designer.html');
 await expect(page.locator('.gjs-block')).toHaveCount(11);
 await page.evaluate((kind)=>{
  const editor=window.emailDesignerTest.editor();
  const row=editor.getWrapper().append('<table role="presentation" width="100%"><tr><td width="50%" style="padding:10px;height:160px;"></td><td width="50%" style="padding:10px;height:160px;"></td></tr></table>')[0];
  const cells=row.find('td'); cells[1].addAttributes({id:'drag-destination'});
  const image=cells[0].append(kind === 'image' ? {type:'image',attributes:{id:'movable-content',src:'https://example.com/drag.png',alt:'Drag product'},style:{width:'120px',height:'80px'}} : {type:'text',attributes:{id:'movable-content'},content:'Move this text'})[0];
  editor.select(image);
 },kind);
 const handle=page.locator('.gjs-toolbar-item[draggable=true]').first();
 await expect(handle).toBeVisible();
 const origin=await handle.boundingBox();
 const target=await page.frameLocator('.gjs-frame').locator('#drag-destination').boundingBox();
 await page.mouse.move(origin.x+origin.width/2,origin.y+origin.height/2);
 await page.mouse.down();
 await page.mouse.move(target.x+target.width/2,target.y+target.height/2,{steps:20});
 await page.mouse.up();
 await expect(page.frameLocator('.gjs-frame').locator('#drag-destination #movable-content')).toHaveCount(1);
});

test('multiple uploaded images are inserted in separate columns', async ({page})=>{
 let index=0;
 await page.route('**/uploadImage',route=>route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({success:true,data:{url:`https://example.com/upload-${++index}.png`}})}));
 await page.goto('http://127.0.0.1:3017/tests/email-designer.html');
 await expect(page.locator('.gjs-block')).toHaveCount(11);
 await page.getByRole('button',{name:'Add image',exact:true}).click();
 await page.locator('.gjs-am-file-uploader input[type=file]').setInputFiles([
  {name:'one.png',mimeType:'image/png',buffer:Buffer.from('one')},
  {name:'two.png',mimeType:'image/png',buffer:Buffer.from('two')},
 ]);
 await expect(page.locator('#exported')).toContainText('upload-2.png');
 const rows=await page.evaluate(()=>{
  const html=window.emailDesignerTest.snapshot().html;
  const doc=new DOMParser().parseFromString(html,'text/html');
  return Array.from(doc.querySelectorAll('tr')).some(row=>Array.from(row.cells).filter(cell=>cell.querySelector('img')).length===2);
 });
 expect(rows).toBe(true);
});

test('shows upload progress inside the image library and a completion message', async ({page})=>{
 let release; const pending=new Promise(resolve=>{release=resolve;});
 await page.route('**/uploadImage',async route=>{await pending;await route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({success:true,data:{url:'https://example.com/status.png'}})});});
 await page.goto('http://127.0.0.1:3017/tests/email-designer.html');
 await expect(page.locator('.gjs-block')).toHaveCount(11);
 await page.getByRole('button',{name:'Add image',exact:true}).click();
 await page.locator('.gjs-am-file-uploader input[type=file]').setInputFiles({name:'status.png',mimeType:'image/png',buffer:Buffer.from('image')});
 await expect(page.locator('.gjs-am-file-uploader [role=status]')).toContainText('1 of 1: status.png');
 await expect(page.getByRole('progressbar',{name:'Current image upload progress'})).toBeVisible();
 release();
 await expect(page.getByRole('status')).toContainText('1 image(s) uploaded');
});

test('a newly dropped image block uses its own upload target, not a previous image', async ({page})=>{
 let index=0; const purposes=[];
 await page.route('**/uploadImage',route=>{purposes.push(route.request().postData().includes('marketing-email'));return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({success:true,data:{url:`https://example.com/independent-${++index}.png`}})});});
 await page.goto('http://127.0.0.1:3017/tests/email-designer.html');
 await expect(page.locator('.gjs-block')).toHaveCount(11);
 await page.getByRole('button',{name:'Add image',exact:true}).click();
 await page.locator('.gjs-am-file-uploader input[type=file]').setInputFiles({name:'image.png',mimeType:'image/png',buffer:Buffer.from('one')});
 await expect(page.locator('#exported')).toContainText('independent-1.png');
 await page.evaluate(()=>{
  const e=window.emailDesignerTest.editor();e.AssetManager.close();
  const image=e.getWrapper().find('td')[0].append({type:'image',attributes:{id:'new-drop-target'}})[0];
  e.select(image);e.runCommand('open-assets',{target:image});
 });
 await page.locator('.gjs-am-file-uploader input[type=file]').setInputFiles({name:'image.png',mimeType:'image/png',buffer:Buffer.from('two')});
 await expect(page.locator('#exported')).toContainText('independent-2.png');
 const result=await page.evaluate(()=>window.emailDesignerTest.snapshot().html);
 expect(result).toContain('independent-1.png');
 expect((result.match(/<img /g)||[]).length).toBe(2);
 const src=await page.evaluate(()=>window.emailDesignerTest.editor().getWrapper().find('#new-drop-target')[0].getAttributes().src);
 expect(src).toBe('https://example.com/independent-2.png');
 expect(purposes).toEqual([true,true]);
});
