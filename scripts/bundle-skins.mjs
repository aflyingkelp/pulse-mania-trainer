// node scripts/bundle-skins.mjs <directory containing the six supplied .osk files>
// Only files referenced by native mania mappings are shipped. Tall images are
// packed losslessly into browser-safe strips; no original artwork is rescaled.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {unzipSync} from '../web/vendor/fflate.mjs';
import {parseSkinIni,skinConfig,skinFramePaths,skinPath,imageDimensions} from '../web/skin-core.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const directory=process.argv[2];if(!directory)throw Error('Pass the directory containing the original .osk files.');
const sources=[['hoshimachi-suisei','Hoshimachi Suisei','-- _ Hoshimachi Suisei Kyou mo Kawaii by Nikano _Edit All mode b.osk'],['intelzoz-clouds','intelzoz clouds','- intelzoz clouds.osk'],['noober-no-outline','noober · No outline','noober skin - No outline.osk'],['meowmeowmeow','meowmeowmeow','- meowmeowmeow.osk'],['icetea-orbs','IceTea Orbs','IceTea Orbs.osk'],['barbie','BARbie','BARbie skin.osk']];
const output=path.join(repo,'web/bundled-skins');fs.mkdirSync(output,{recursive:true});
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'pulse-skin-bundle-'));
let registry=[];
try{for(let [slug,label,filename]of sources){
 const archive=fs.readFileSync(path.resolve(directory,filename)),iniFiles=unzipSync(archive,{filter:f=>/\bskin\.ini$/i.test(f.name)}),iniPath=Object.keys(iniFiles).sort((a,b)=>a.length-b.length)[0];
 if(!iniPath)throw Error(filename+' has no skin.ini');
 const root=iniPath.slice(0,iniPath.replaceAll('\\','/').lastIndexOf('/')+1),parsed=parseSkinIni(new TextDecoder().decode(iniFiles[iniPath]));
 const originalPaths=new Map();unzipSync(archive,{filter:f=>{let relative=f.name.startsWith(root)?f.name.slice(root.length):f.name,key=skinPath(relative);if(key&&/\.(png|jpe?g|wav|ogg|mp3)$/i.test(key))originalPaths.set(key,f.name);return false}});
 const paths=[...originalPaths.keys()],wanted=new Set(),coverage=[];
 for(let mode of parsed.modes){let config=skinConfig(parsed,+mode.Keys),notes=config.lanes.map(l=>skinFramePaths(paths,l.note));coverage.push({keys:+mode.Keys,notes:notes.filter(a=>a.length).length});for(let name of [...config.lanes.flatMap(l=>[l.note,l.head,l.body,l.tail,l.key,l.pressed]),...Object.values(config.stages),...config.hits])for(let p of skinFramePaths(paths,name))wanted.add(p)}
 const hit=['normal-hitnormal.wav','normal-hitnormal.ogg','normal-hitnormal.mp3','soft-hitnormal.wav'].find(p=>originalPaths.has(p));if(hit)wanted.add(hit);
 const selectedOriginal=new Set([...wanted].map(p=>originalPaths.get(p))),selected=unzipSync(archive,{filter:f=>selectedOriginal.has(f.name)}),files={},conversions=[];
 for(let assetPath of wanted){let bytes=selected[originalPaths.get(assetPath)];if(!bytes)throw Error('Missing '+assetPath);let data={id:'included-'+slug+':'+assetPath,size:bytes.length,data:Buffer.from(bytes).toString('base64')};if(/\.(png|jpe?g)$/i.test(assetPath)){let dimensions=imageDimensions(bytes);if(!dimensions||dimensions.height>8192||dimensions.width>8192){let index=conversions.length,input=path.join(temporary,slug+'-'+index+'.source'),output=path.join(temporary,slug+'-'+index+'.png');fs.writeFileSync(input,bytes);conversions.push({assetPath,input,output})}}files[assetPath]=data}
 if(conversions.length){let manifest=path.join(temporary,slug+'.json');fs.writeFileSync(manifest,JSON.stringify(conversions));execFileSync('pwsh',['-NoLogo','-NoProfile','-File',path.join(repo,'scripts/pack-skin-images.ps1'),'-Manifest',manifest],{stdio:'pipe',maxBuffer:2000000});let results=JSON.parse(fs.readFileSync(manifest,'utf8'));for(let converted of Array.isArray(results)?results:[results]){let bytes=fs.readFileSync(converted.output);Object.assign(files[converted.assetPath],{size:bytes.length,data:bytes.toString('base64'),sourceWidth:converted.sourceWidth,sourceHeight:converted.sourceHeight,stripHeight:converted.stripHeight,pixelSha256:converted.pixelSha256})}}
 const id='included-'+slug,skin={id,name:label,originalName:parsed.general.Name||filename,author:parsed.general.Author||'Original skin authors',version:parsed.general.Version||'1.0',general:parsed.general,modes:parsed.modes,files,bundled:true,imported:0,warnings:[...parsed.warnings,'Original gameplay assets from the supplied '+filename+'. Trainer menus and HUD remain available.',...(conversions.length?['Oversized textures are packed losslessly into strips with their original dimensions and pixels preserved.']:[])]};
 fs.writeFileSync(path.join(output,slug+'.json'),JSON.stringify(skin)+'\n');
 const previewConfig=skinConfig(skin,parsed.modes.some(m=>+m.Keys===4)?4:+parsed.modes[0].Keys),previewPath=skinFramePaths(Object.keys(files),previewConfig.lanes[0].note)[0];let preview=null;
 if(previewPath)preview='data:image/'+(/\.jpe?g$/i.test(previewPath)?'jpeg':'png')+';base64,'+files[previewPath].data;
 registry.push({id,name:label,author:skin.author,bundled:true,modes:parsed.modes.map(m=>({Keys:m.Keys})),supportedKeys:coverage.filter(c=>c.notes===c.keys).map(c=>c.keys),fileCount:Object.keys(files).length,preview,assetPath:'bundled-skins/'+slug+'.json'});
 console.log(JSON.stringify({id,modes:coverage,files:Object.keys(files).length,bytes:Object.values(files).reduce((n,f)=>n+f.size,0),converted:conversions.map(c=>c.assetPath),archiveSha256:createHash('sha256').update(archive).digest('hex')}));
 }
 const kezzie=JSON.parse(fs.readFileSync(path.join(repo,'web/default-skin.json'),'utf8'));
 registry.unshift({id:kezzie.id,name:kezzie.name,author:kezzie.author,bundled:true,modes:kezzie.modes.map(m=>({Keys:m.Keys})),supportedKeys:kezzie.modes.map(m=>+m.Keys),fileCount:Object.keys(kezzie.files).length,preview:'data:image/png;base64,'+kezzie.files['4k/circlep2.png'].data,assetPath:'default-skin.json'});
 fs.writeFileSync(path.join(repo,'web/skin-library.mjs'),`// Generated metadata; assets load only when selected.\nexport const BUNDLED_SKINS=${JSON.stringify(registry)};\nexport function listBundledSkins(){return BUNDLED_SKINS}\nexport function isBundledSkin(id){return BUNDLED_SKINS.some(skin=>skin.id===id)}\nconst loaded=new Map();\nexport async function loadBundledSkin(id){let info=BUNDLED_SKINS.find(skin=>skin.id===id);if(!info)return null;if(!loaded.has(id))loaded.set(id,fetch(new URL(info.assetPath,document.baseURI)).then(async response=>{if(!response.ok)throw Error(info.name+' could not be loaded. Reload to retry.');let skin=await response.json();if(skin.id!==id)throw Error('Unexpected skin data.');return skin}).catch(error=>{loaded.delete(id);throw error}));return loaded.get(id)}\n`);
}finally{const cleanupPath=path.resolve(temporary),tempRoot=path.resolve(os.tmpdir());if(!cleanupPath.startsWith(tempRoot+path.sep)||!path.basename(cleanupPath).startsWith('pulse-skin-bundle-'))throw Error('Unexpected temporary cleanup path');fs.rmSync(cleanupPath,{recursive:true,force:true})}
