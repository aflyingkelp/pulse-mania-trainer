import {loadBundledSkin} from './skin-library.mjs';
export {BUNDLED_SKINS,listBundledSkins,isBundledSkin} from './skin-library.mjs';
export const DEFAULT_SKIN_ID='default-laikit-kezzie-v1';
export function migrateDefaultSkin(saved={}){return !saved.kezzieDefaultVersion&&(!saved.skinId||saved.skinId==='builtin')?{skinId:DEFAULT_SKIN_ID,kezzieDefaultVersion:1}:{skinId:saved.skinId||DEFAULT_SKIN_ID,kezzieDefaultVersion:1}}
export async function bundledSkin(id=DEFAULT_SKIN_ID){return loadBundledSkin(id)}
export async function skinAsset(skin,path,storage){let file=skin.files[path];if(!file)return null;if(skin.bundled){let bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));return new Blob([bytes],{type:/\.png$/i.test(path)?'image/png':/\.jpe?g$/i.test(path)?'image/jpeg':/\.ogg$/i.test(path)?'audio/ogg':/\.mp3$/i.test(path)?'audio/mpeg':'audio/wav'})}return(await storage.get('skin-assets',file.id))?.blob||null}
