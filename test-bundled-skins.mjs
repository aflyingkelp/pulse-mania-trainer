import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BUNDLED_SKINS,listBundledSkins,loadBundledSkin,isBundledSkin} from './web/skin-library.mjs';
import {skinConfig,skinFramePaths,imageDimensions} from './web/skin-core.mjs';

assert.equal(BUNDLED_SKINS.length,7);
assert.equal(new Set(BUNDLED_SKINS.map(s=>s.id)).size,7);
for(const info of listBundledSkins()){
 assert.ok(isBundledSkin(info.id));assert.match(info.preview,/^data:image\/(png|jpeg);base64,/);
 const skin=JSON.parse(fs.readFileSync('web/'+info.assetPath,'utf8'));
 assert.equal(skin.id,info.id);assert.equal(Object.keys(skin.files).length,info.fileCount);
 for(const [path,file] of Object.entries(skin.files))if(/\.(png|jpe?g)$/.test(path)){
  const dimensions=imageDimensions(Buffer.from(file.data,'base64'));
  assert.ok(dimensions,path+' is a browser image');assert.ok(dimensions.width<=8192&&dimensions.height<=8192,path+' fits the image limit');
  if(file.stripHeight){assert.ok(file.sourceHeight>8192);assert.ok(Math.ceil(file.sourceHeight/file.stripHeight)*file.sourceWidth<=dimensions.width);assert.ok(file.stripHeight<=dimensions.height)}
 }
 for(const keys of info.supportedKeys){
  const config=skinConfig(skin,keys),paths=Object.keys(skin.files);
  for(const lane of config.lanes)assert.ok(skinFramePaths(paths,lane.note).length,info.name+' supplies original '+keys+'K note sprites');
  const names=new Set([...config.lanes.flatMap(l=>[l.note,l.head,l.body,l.tail,l.key,l.pressed]),...Object.values(config.stages),...config.hits]);
  let pixels=0;for(const name of names)for(const path of skinFramePaths(paths,name)){const size=imageDimensions(Buffer.from(skin.files[path].data,'base64'));pixels+=size.width*size.height}
  assert.ok(pixels<=24*1048576,info.name+' '+keys+'K fits the decoded image budget ('+pixels+' pixels)');
 }
}
console.log('PASS all seven original skin packs contain safe images and complete native note mappings within the decode budget');

globalThis.document={baseURI:'https://trainer.test/'};
let requested=[];globalThis.fetch=async url=>{requested.push(String(url));return Response.json(JSON.parse(fs.readFileSync('web/'+new URL(url).pathname.slice(1),'utf8')))};
assert.equal(requested.length,0);listBundledSkins();assert.equal(requested.length,0);
const first=await loadBundledSkin(BUNDLED_SKINS[0].id);assert.equal(requested.length,1);
assert.equal(await loadBundledSkin(BUNDLED_SKINS[0].id),first);assert.equal(requested.length,1);
assert.equal(await loadBundledSkin('unknown'),null);assert.equal(requested.length,1);
console.log('PASS listing previews fetches no packs, and selecting one skin loads only that skin once');
